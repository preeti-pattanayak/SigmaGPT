import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const IDEAS = [
  ['✍️ Write', 'Help me write '],
  ['🎓 Learn', 'Explain in simple words: '],
  ['💻 Code', 'Help me with this code: '],
  ['🧪 Test cases', 'Write test cases for '],
  ['☕ Life stuff', 'Give me advice about '],
  ['💡 Surprise me', 'Teach me something interesting'],
];

const PAGES = [['📁', 'Projects'], ['📚', 'Library'], ['💻', 'Code'], ['🧭', 'Explore'], ['🔌', 'Plugins']];
const FIXED = {
  Code: ['Find the bug in this code: ', 'Explain this code: ', 'Write JUnit tests for ', 'Write a Selenium test in Java for '],
  Explore: ['Ask me Java interview questions', 'Give me a project idea about ', 'Make a study plan for '],
  Plugins: []
};

function load(name) {
  try { return JSON.parse(localStorage.getItem(`sigma-${name}`)) || []; } catch { return []; }
}

// Projects and Library are saved in this browser only.
function Page({ name, onUse }) {
  const [items, setItems] = useState(() => load(name));
  const [value, setValue] = useState('');
  const fixed = FIXED[name];
  const save = next => {
    setItems(next);
    try { localStorage.setItem(`sigma-${name}`, JSON.stringify(next)); } catch {}
  };
  const add = e => {
    e.preventDefault();
    const text = value.trim();
    if (text && !items.includes(text)) save([...items, text]);
    setValue('');
  };
  const list = fixed || items;
  return (
    <section className="page">
      <h2>{name}</h2>
      {!fixed && (
        <form className="add" onSubmit={add}>
          <input value={value} onChange={e => setValue(e.target.value)} placeholder={name === 'Projects' ? 'New project name' : 'Save a prompt'} />
          <button>Add</button>
        </form>
      )}
      {!list.length && <p>{name === 'Plugins' ? 'No plugins yet. Coming soon.' : 'Nothing here yet.'}</p>}
      {list.map(item => (
        <div className="card" key={item}>
          <button onClick={() => onUse(name === 'Projects' ? `For my project "${item}": ` : item)}>{item}</button>
          {!fixed && <button onClick={() => save(items.filter(i => i !== item))} aria-label={`Delete ${item}`}>×</button>}
        </div>
      ))}
    </section>
  );
}

// Resizes to at most 1280px and converts to JPEG so uploads stay small.
async function shrink(picture) {
  const bitmap = await createImageBitmap(picture);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export default function App() {
  const [threads, setThreads] = useState([]);
  const [threadId, setThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [sidebar, setSidebar] = useState(() => window.innerWidth > 640);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState('');
  const [image, setImage] = useState('');
  const file = useRef(null);
  const abort = useRef(null);
  const end = useRef(null);
  const box = useRef(null);

  async function api(path, options) {
    const res = await fetch(`/api${path}`, options);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Cannot reach the server.');
    return res;
  }

  const loadThreads = () =>
    api('/threads').then(r => r.json()).then(setThreads).catch(e => setError(e.message));

  useEffect(() => { loadThreads(); }, []);
  useEffect(() => { end.current?.scrollIntoView(); }, [messages]);

  async function open(id) {
    setError(''); setPage(''); setImage('');
    try {
      const thread = await (await api(`/threads/${id}`)).json();
      setThreadId(id);
      setMessages(thread.messages);
    } catch (e) { setError(e.message); }
  }

  function newChat() { setThreadId(null); setMessages([]); setError(''); setPage(''); setImage(''); }

  function use(text) {
    setInput(text); setPage('');
    setTimeout(() => box.current?.focus());
  }

  async function attach(e) {
    const picked = e.target.files[0];
    e.target.value = '';
    if (!picked) return;
    if (picked.type.startsWith('image/')) {
      try { setImage(await shrink(picked)); setError(''); }
      catch { setError('Could not read that image.'); }
      return;
    }
    const next = `${input}\n\nFile ${picked.name}:\n${await picked.text()}`;
    if (next.length > 8000) return setError('That file is too long. The limit is 8000 characters.');
    setError(''); setInput(next);
  }

  function listen() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) return setError('Voice typing is not supported in this browser.');
    const speech = new Speech();
    speech.lang = 'en-IN';
    speech.onresult = e => setInput(t => `${t} ${e.results[0][0].transcript}`.trim());
    speech.onerror = () => setError('Could not hear you. Check microphone permission.');
    speech.start();
  }

  async function remove(id) {
    try {
      await api(`/threads/${id}`, { method: 'DELETE' });
      if (id === threadId) newChat();
      loadThreads();
    } catch (e) { setError(e.message); }
  }

  async function send(e) {
    e?.preventDefault();
    const text = input.trim() || (image ? 'Describe this image.' : '');
    if (!text || busy) return;
    const picture = image || undefined;
    setImage('');
    setInput(''); setError(''); setBusy(true);
    setMessages(m => [...m, { role: 'user', content: text, image: picture }, { role: 'assistant', content: '' }]);
    abort.current = new AbortController();
    try {
      const res = await api('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId, message: text, image: picture }),
        signal: abort.current.signal
      });
      setThreadId(res.headers.get('X-Thread-Id'));
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        setMessages(m => [...m.slice(0, -1), { role: 'assistant', content: m.at(-1).content + value }]);
      }
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message);
    }
    setBusy(false);
    loadThreads();
  }

  const empty = !messages.length;
  const shown = threads.filter(t => t.title.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className={sidebar ? 'app' : 'app closed'}>
      <button className="toggle" onClick={() => setSidebar(!sidebar)} aria-label="Toggle sidebar">☰</button>
      {sidebar && (
        <aside>
          <div className="brand"><span>Σ</span> SigmaGPT</div>
          <button className="new" onClick={newChat} disabled={busy}>＋ New chat</button>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search chats" aria-label="Search chats" />
          {PAGES.map(([icon, name]) => (
            <button key={name} className={page === name ? 'link active' : 'link'} onClick={() => setPage(name)}>{icon} {name}</button>
          ))}
          <small>Your chats</small>
          <nav>
            {shown.map(t => (
              <div key={t._id} className={t._id === threadId ? 'row active' : 'row'}>
                <button onClick={() => open(t._id)} disabled={busy}>{t.title}</button>
                <button onClick={() => remove(t._id)} disabled={busy} aria-label={`Delete ${t.title}`}>×</button>
              </div>
            ))}
          </nav>
          <div className="profile"><span>P</span> Preeti</div>
        </aside>
      )}
      <main className={empty && !page ? 'empty' : ''}>
        {page ? <Page key={page} name={page} onUse={use} /> : <>
        {empty
          ? <h1><span>Σ</span> {greeting()}</h1>
          : (
            <section>
              {messages.map((m, i) => (
                <article key={i} className={m.role}>
                  {m.image && <img src={m.image} alt="Uploaded" />}
                  <Markdown remarkPlugins={[remarkGfm]}>{m.content || 'Thinking…'}</Markdown>
                </article>
              ))}
              <div ref={end} />
            </section>
          )}
        {error && <p role="alert">{error}</p>}
        <form className="composer" onSubmit={send}>
          <textarea
            ref={box}
            value={input}
            aria-label="Message"
            placeholder="How can I help you today?"
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e); }}
          />
          {image && (
            <div className="preview">
              <img src={image} alt="Selected" />
              <button type="button" onClick={() => setImage('')} aria-label="Remove image">×</button>
            </div>
          )}
          <div className="bar">
            <button type="button" onClick={() => file.current.click()} aria-label="Attach an image or text file">＋</button>
            <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/webp,.txt,.md,.js,.jsx,.java,.json,.py,.csv,.log" onChange={attach} />
            <small>gpt-oss-20b</small>
            <button type="button" onClick={listen} aria-label="Voice typing">🎤</button>
          {busy
            ? <button type="button" className="send" onClick={() => abort.current.abort()} aria-label="Stop">■</button>
            : <button className="send" disabled={!input.trim() && !image} aria-label="Send">↑</button>}
          </div>
        </form>
        {empty && (
          <div className="ideas">
            {IDEAS.map(([label, start]) => (
              <button key={label} onClick={() => { setInput(start); box.current.focus(); }}>{label}</button>
            ))}
          </div>
        )}
        </>}
      </main>
    </div>
  );
}
