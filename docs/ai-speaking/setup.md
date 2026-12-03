# Local setup — AI Speaking Partner

## Requirements

- Windows 11 / macOS / Linux.
- Node.js 22.12+, pnpm 10+.
- Docker Desktop for the existing PostgreSQL and Redis services.
- Ollama installed locally: https://ollama.com/download.
- Models: chat `qwen2.5:1.5b`; embeddings `nomic-embed-text`.

## 1. Start existing infrastructure

From repository root:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d postgres redis
pnpm install
pnpm db:generate
```

Do not overwrite an existing working .env.

## 2. Install and download local models

```powershell
ollama pull qwen2.5:1.5b
ollama pull nomic-embed-text
ollama list
Invoke-RestMethod http://127.0.0.1:11434/api/tags
```

Ollama normally starts its local service automatically. If the port is already in use, do not run another `ollama serve`; check the API tags endpoint instead.

## 3. Configure environment

Add to the root .env:

```env
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_CHAT_MODEL=qwen2.5:1.5b
OLLAMA_EMBED_MODEL=nomic-embed-text
OLLAMA_TIMEOUT_MS=120000
```

NestJS reads this configuration. Do not put the Ollama URL in Angular.

## 4. Apply database migration

```powershell
pnpm exec prisma migrate status --schema=libs/database/prisma/schema.prisma
pnpm exec prisma migrate deploy --schema=libs/database/prisma/schema.prisma
pnpm db:generate
```

Never run `prisma migrate reset` on a database containing lessons you want to keep.

## 5. Start the app

Use separate PowerShell terminals:

```powershell
pnpm nx serve api
pnpm nx serve web
```

Open http://localhost:4200. The top navigation now includes Listening, AI Speaking and Dictation.

## 6. Verify and seed RAG

```powershell
Invoke-RestMethod http://localhost:3000/api/v1/speaking/health
Invoke-RestMethod -Method Post http://localhost:3000/api/v1/speaking/knowledge/seed
```

The seed endpoint only embeds the starter data the first time; subsequent page visits do not re-embed the same data.

## 7. API quick reference

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/v1/speaking/health | Check Ollama and configured model availability |
| POST | /api/v1/speaking/knowledge/seed | Seed A1/A2 knowledge |
| GET | /api/v1/speaking/knowledge/search?q=...&level=A1&topic=Daily%20Life | Inspect RAG results |
| POST | /api/v1/speaking/conversations | Create session |
| POST | /api/v1/speaking/conversations/:id/turn/stream | Stream tutor tokens and receive final feedback |
| GET | /api/v1/speaking/conversations/:id | Load conversation history |

## 8. Speed and streaming notes

- The API keeps the chat and embedding models loaded for 30 minutes.
- Tutor context is limited to 2048 tokens, output to 160 tokens and recent history to eight messages.
- Responses stream token-by-token after retrieval completes. The first request after starting Ollama can still be slower while the model loads.
- Actual speed depends on CPU, RAM, GPU/VRAM and other programs using the machine. A smaller model is faster but may give weaker corrections.

## 9. Dictation

Open http://localhost:4200/dictation. Select A1/A2/B1 and a topic, listen to the sentence and type each word in order. The first version uses browser SpeechSynthesis and a small bundled exercise set.

## Troubleshooting

- Ollama offline: check `Invoke-RestMethod http://127.0.0.1:11434/api/tags`.
- Model unavailable: run the exact `ollama pull` command above.
- Slow first answer: wait for model warm-up; subsequent turns should benefit from keep-alive.
- RAG results empty: seed starter data and confirm exact level/topic labels.
- API cannot connect: confirm the root .env uses `127.0.0.1` and restart NestJS.
- Database errors: inspect migration status; do not reset a database with existing lessons.

## Security

Speaking endpoints are unauthenticated in this development milestone. Keep the API on localhost until authentication, per-user ownership, rate limits and abuse controls are implemented.
