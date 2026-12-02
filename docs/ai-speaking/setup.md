# Local setup — AI Speaking Partner

## Requirements

- Windows 11 / macOS / Linux.
- Node.js 22.12+, pnpm 10+.
- Docker Desktop for the existing PostgreSQL and Redis services.
- Ollama installed locally: https://ollama.com/download.
- Starting models: chat qwen2.5:1.5b; embeddings nomic-embed-text.

The 1.5B chat model is a modest starting point for a laptop with 16 GB RAM and an RTX 3050 4 GB. If responses are too weak, try a larger quantized model only after checking memory use.

## 1. Start existing infrastructure

From repository root:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d postgres redis
pnpm install
pnpm db:generate
```

If you already have a working .env, do not overwrite it. Confirm PostgreSQL is available before continuing.

## 2. Install and download local models

Open PowerShell:

```powershell
ollama pull qwen2.5:1.5b
ollama pull nomic-embed-text
ollama list
Invoke-RestMethod http://localhost:11434/api/tags
```

Ollama normally starts its local service automatically.

## 3. Configure environment

Add these values to the root .env file:

```env
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_CHAT_MODEL=qwen2.5:1.5b
OLLAMA_EMBED_MODEL=nomic-embed-text
OLLAMA_TIMEOUT_MS=120000
```

Do not put model endpoints or secrets in Angular. NestJS calls Ollama server-side.

## 4. Apply database migration

Check migration state first:

```powershell
pnpm exec prisma migrate status --schema=libs/database/prisma/schema.prisma
pnpm exec prisma migrate deploy --schema=libs/database/prisma/schema.prisma
pnpm db:generate
```

Do not use prisma migrate reset on a database containing lessons you want to keep.

## 5. Start the app

Run each command in its own terminal:

```powershell
pnpm nx serve api
pnpm nx serve web
```

Open http://localhost:4200/speaking.

The current Speaking MVP does not require the audio worker or Python Whisper service. Existing listening features continue to use their current services.

## 6. Seed starter knowledge

When Ollama is online, the Speaking page attempts to seed the starter knowledge automatically. You can also run:

```powershell
Invoke-RestMethod -Method Post http://localhost:3000/api/v1/speaking/knowledge/seed
```

The seed endpoint is idempotent for the bundled starter set. It includes A1/A2 grammar, vocabulary and conversation notes.

## 7. Ingest your own material

Send a JSON payload to POST /api/v1/speaking/knowledge/ingest:

```json
{
  "source": "my-a2-notes",
  "documents": [
    {
      "title": "Talking about weekend plans",
      "content": "Use be going to + base verb for future plans. Example: I am going to visit my friend this weekend.",
      "level": "A2",
      "topic": "Plans",
      "category": "grammar"
    }
  ]
}
```

Use plain text you have permission to store. Keep each document focused on one grammar point, vocabulary set or conversation situation.

## 8. API quick reference

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/v1/speaking/health | Check local Ollama connectivity |
| POST | /api/v1/speaking/knowledge/seed | Load starter A1/A2 knowledge |
| POST | /api/v1/speaking/knowledge/ingest | Add custom knowledge documents |
| GET | /api/v1/speaking/knowledge/search?q=...&level=A1&topic=Daily%20Life | Inspect retrieved chunks |
| POST | /api/v1/speaking/conversations | Create a session |
| POST | /api/v1/speaking/conversations/:id/turn | Submit a learner turn |
| GET | /api/v1/speaking/conversations/:id | Load session and messages |

## Troubleshooting

- Ollama offline: start the Ollama app and check port 11434.
- Model not found: run the exact ollama pull command above.
- Embedding error: confirm nomic-embed-text is installed and the API uses the same Ollama host.
- Slow response: use a smaller model, close GPU-heavy apps and keep conversation history short.
- No knowledge results: seed starter data and verify level/topic metadata.
- Database error: inspect prisma migrate status; never reset a database containing lessons to fix a migration issue.

## Security note

This is a local-development milestone. Speaking endpoints are not authenticated. Do not expose port 3000 publicly until authentication, authorization, per-user data ownership, rate limiting and abuse controls are implemented.
