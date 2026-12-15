import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import chat from './src/routes.js';

const { PORT = 8080, MONGODB_URI, LLM_API_KEY, LLM_MODEL, LLM_BASE_URL } = process.env;
if (!MONGODB_URI || !LLM_API_KEY || !LLM_MODEL || !LLM_BASE_URL) {
  console.error('Missing settings. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const app = express();
app.use(express.json({ limit: '5mb' }));
app.use('/api', chat);
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return res.end();
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

await mongoose.connect(MONGODB_URI);
// Local only: there is no login yet.
app.listen(PORT, '127.0.0.1', () => console.log(`API on http://localhost:${PORT}`));
