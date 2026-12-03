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
AI_SERVICE_URL=http://127.0.0.1:8001
SPEECH_TRANSCRIPTION_TIMEOUT_MS=120000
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

# In a separate terminal, run the local Faster-Whisper service
cd services/ai-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
uvicorn listening_lab_ai.main:app --reload --port 8001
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
| POST | /api/v1/speaking/voice/transcribe | Transcribe microphone audio with local Faster-Whisper |
| GET | /api/v1/speaking/knowledge/search?q=...&level=A1&topic=Daily%20Life | Inspect RAG results |
| POST | /api/v1/speaking/conversations | Create session |
| GET | /api/v1/speaking/conversations | List recent sessions |
| POST | /api/v1/speaking/conversations/:id/turn/stream | Stream tutor tokens and receive final feedback |
| GET | /api/v1/speaking/conversations/:id | Load conversation history |

The root `.env.example` already includes `AI_SERVICE_URL`; add `SPEECH_TRANSCRIPTION_TIMEOUT_MS=120000` if you want to override the voice request timeout.

## 8. Speed and streaming notes

- The API keeps the chat and embedding models loaded for 30 minutes.
- Tutor context is limited to 2048 tokens, output to 160 tokens and recent history to eight messages.
- Responses stream token-by-token after retrieval completes. The first request after starting Ollama can still be slower while the model loads.
- Actual speed depends on CPU, RAM, GPU/VRAM and other programs using the machine. A smaller model is faster but may give weaker corrections.

## 9. Conversation history

The Speaking page lists up to 30 recent sessions. Choose **Resume** to load the saved messages and continue the same conversation. The initial tutor greeting is saved in the database. Voice conversation uses browser speech recognition and speech synthesis; the Faster-Whisper upload route remains the manual fallback.

## 10. Dictation

Open http://localhost:4200/dictation. Select a CEFR level (A1–C1), topic and practice mode: individual words, useful phrases or complete sentences. Listen to the current unit, replay it slowly or play the full sentence. Correct completion reveals the Vietnamese meaning of the full sentence.

## Troubleshooting

- Ollama offline: check `Invoke-RestMethod http://127.0.0.1:11434/api/tags`.
- Model unavailable: run the exact `ollama pull` command above.
- Slow first answer: wait for model warm-up; subsequent turns should benefit from keep-alive.
- RAG results empty: seed starter data and confirm exact level/topic labels.
- API cannot connect: confirm the root .env uses `127.0.0.1` and restart NestJS.
- Database errors: inspect migration status; do not reset a database with existing lessons.

## Microphone practice

Open AI Speaking, start a session, then choose **Start voice conversation**. Allow microphone and speech recognition permissions. In supported Chrome/Edge versions, interim speech text appears while you talk. When you finish a turn, the recognized text is sent to Ollama; the tutor streams a response, reads it aloud, and automatically listens for your next turn. Press **Stop voice** to end the loop. This is turn-based voice interaction, not full-duplex audio streaming. Browser speech recognition may use the browser vendor's cloud speech service; it is not guaranteed to run locally.\n\nIf browser speech recognition is unavailable, use **Record then transcribe**. This fallback records up to 60 seconds and sends the audio to the local Faster-Whisper service. Review the recognized text before sending it to the tutor.

The default transcription model is `small` on CPU with int8 in the AI service. The first transcription may download/load model weights and take time. Set `WHISPER_MODEL`, `WHISPER_DEVICE` and `WHISPER_COMPUTE_TYPE` in the AI service environment to tune it.

## Security

Speaking endpoints are unauthenticated in this development milestone. Keep the API on localhost until authentication, per-user ownership, rate limits and abuse controls are implemented.
