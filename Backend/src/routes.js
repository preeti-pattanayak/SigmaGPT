import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import Thread from './Thread.js';
import { streamReply } from './llm.js';

const router = Router();
const HISTORY_LIMIT = 20;

router.param('id', (req, res, next, id) =>
  isValidObjectId(id) ? next() : res.status(404).json({ error: 'Chat not found.' }));

router.get('/threads', async (req, res) => {
  res.json(await Thread.find({}, 'title updatedAt').sort({ updatedAt: -1 }));
});

router.get('/threads/:id', async (req, res) => {
  const thread = await Thread.findById(req.params.id);
  thread ? res.json(thread) : res.status(404).json({ error: 'Chat not found.' });
});

router.delete('/threads/:id', async (req, res) => {
  await Thread.findByIdAndDelete(req.params.id);
  res.sendStatus(204);
});

router.post('/chat', async (req, res) => {
  const { threadId, message, image } = req.body ?? {};
  if (image && !(typeof image === 'string' && image.startsWith('data:image/jpeg;base64,') && image.length < 4_000_000)) {
    return res.status(400).json({ error: 'That image is not supported or is too large.' });
  }
  if (typeof message !== 'string' || !message.trim() || message.length > 8000) {
    return res.status(400).json({ error: 'Send a message of 1 to 8000 characters.' });
  }
  const thread = threadId
    ? isValidObjectId(threadId) && await Thread.findById(threadId)
    : new Thread({ title: message.trim().slice(0, 40), messages: [] });
  if (!thread) return res.status(404).json({ error: 'Chat not found.' });

  thread.messages.push({ role: 'user', content: message, image });
  await thread.save();

  const abort = new AbortController();
  res.on('close', () => abort.abort());
  res.set({ 'Content-Type': 'text/plain; charset=utf-8', 'X-Thread-Id': thread.id });
  res.flushHeaders();

  let reply = '';
  try {
    const recent = thread.messages.slice(-HISTORY_LIMIT);
    // Only the newest image is sent, to keep requests small.
    const pictured = recent.findLast(m => m.image);
    const history = recent.map(m => ({
      role: m.role,
      content: m === pictured
        ? [{ type: 'text', text: m.content }, { type: 'image_url', image_url: { url: m.image } }]
        : m.content
    }));
    for await (const text of streamReply(history, abort.signal)) {
      reply += text;
      res.write(text);
    }
  } catch (err) {
    if (!abort.signal.aborted) {
      console.error(err);
      res.write('\n\nThe reply failed. Check the server log and try again.');
    }
  }
  if (reply) {
    thread.messages.push({ role: 'assistant', content: reply });
    await thread.save();
  }
  res.end();
});

export default router;
