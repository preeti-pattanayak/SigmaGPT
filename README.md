# SigmaGPT

A ChatGPT-style chat app: React, Express, MongoDB, any OpenAI-compatible model API.

## Run
Needs Node 18+ and MongoDB (local or Atlas).

    cd Backend && cp .env.example .env   # fill in the key and model
    npm install && npm run dev
    # second terminal
    cd Frontend && npm install && npm run dev

Open the URL Vite prints.

## Roadmap
1. Done: streaming replies, saved chats, stop, delete, markdown
2. Sign up / login (JWT), chats per user, rate limiting
3. Rename, search, regenerate, edit a message
4. API tests, UI tests, CI
5. Deployment
