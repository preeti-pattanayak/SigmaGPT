// Yields the reply piece by piece from an OpenAI-compatible streaming endpoint.
export async function* streamReply(messages, signal) {
  // A message with an array as content carries an image, so it needs a vision model.
  const vision = messages.some(m => Array.isArray(m.content));
  const model = vision ? process.env.LLM_VISION_MODEL || 'qwen/qwen3.8-27b' : process.env.LLM_MODEL;
  const res = await fetch(`${process.env.LLM_BASE_URL}/chat/completions`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.LLM_API_KEY}` },
    body: JSON.stringify({ model, messages, stream: true, ...(model.startsWith('qwen/') && { reasoning_effort: 'none' }) })
  });
  if (!res.ok) throw new Error(`Model request failed (${res.status}): ${await res.text()}`);

  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of res.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      const text = JSON.parse(data).choices?.[0]?.delta?.content;
      if (text) yield text;
    }
  }
}
