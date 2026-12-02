# Listening Lab

A personal English listening practice platform built around uploaded audio lessons.

## Stack
- Angular + TypeScript (web)
- NestJS + TypeScript (API)
- Nx + pnpm (monorepo)
- Node.js + BullMQ + Redis (background processing)
- Python + FastAPI (AI service)
- faster-whisper, WhisperX and FFmpeg (speech/audio pipeline)
- PostgreSQL + Prisma (data)
- Docker Compose (local infrastructure)

## Architecture
```text
Angular Web -> NestJS API -> PostgreSQL
                    |
                    +-> Redis / BullMQ -> Node Worker -> Python AI Service
```

The API owns application workflows and persistence. Audio processing runs asynchronously in the worker and calls the Python service. The browser never accesses the database directly. Uploaded audio is stored under `LOCAL_STORAGE_PATH`; lesson metadata and transcripts are stored in PostgreSQL.

## Repository layout
```text
apps/web             Angular application
apps/api             NestJS HTTP API
apps/worker          BullMQ worker
services/ai-service  Python FastAPI service
libs/shared          Shared TypeScript types
libs/api-contracts   API contracts
libs/audio           Audio metadata and helpers
libs/database        Prisma schema and client
infrastructure       Local infrastructure
docs                 Architecture and development guides
```

## Prerequisites
- Node.js 22+
- pnpm 10+
- Python 3.11+
- Docker Engine / Docker Desktop

## Quick start
1. Copy `.env.example` to `.env`.
2. Start local dependencies: `docker compose up -d postgres redis`.
3. Install JS dependencies: `pnpm install`.
4. Generate Prisma Client: `pnpm db:generate`.
5. Start API: `pnpm nx serve api`.
6. Start web: `pnpm nx serve web`.
7. Start worker: `pnpm nx serve worker`.

AI service:
```bash
cd services/ai-service
python -m venv .venv
# Activate the virtual environment
pip install -e .
uvicorn listening_lab_ai.main:app --reload --port 8001
```

The transcription endpoint is scaffold-only until secure storage integration and model lifecycle management are implemented.

## Environment
See [.env.example](.env.example). Never commit real secrets or uploaded learner audio.

## Lesson history and audio persistence
- The History panel lists the latest 100 uploaded lessons.
- Selecting a lesson reloads its stored transcript and streams the original audio from the API; it does not require another upload.
- `LOCAL_STORAGE_PATH` defaults to `./storage`. Keep this directory persistent and backed up alongside PostgreSQL. If the API runs in Docker, mount a named volume or host directory at the same path. Do not delete this directory when redeploying, or the database records may point to missing audio.
- The current local-storage adapter is intended for development/single-instance deployments. Multi-instance production deployments should use shared object storage (for example S3-compatible storage) before scaling API replicas.

## Project status
The project includes audio upload/transcription, transcript playback, sentence practice, vocabulary flashcards, shadowing, comprehension and lesson history. Authentication, durable shared object storage, persisted learner progress and full dictionary integration remain future milestones.

## Audio upload pipeline
The Angular home page now includes an audio upload form and automatically polls the lesson until its transcript is ready. During development, the Angular dev server proxies `/api` requests to the NestJS API.

See [Audio pipeline setup and API usage](docs/development/audio-pipeline.md) for the MP3 upload, background transcription and transcript polling flow.

## Documentation
- [Architecture](docs/architecture/overview.md)
- [Development setup](docs/development/setup.md)
- [API conventions](docs/api/conventions.md)
- [Database](docs/database/overview.md)

## License
TBD.
## AI Speaking Partner (local RAG)

A local-first English conversation tutor is available on the `feature/ai-speaking-rag` branch at `/speaking`. It uses Ollama for local chat generation and embeddings, PostgreSQL for knowledge chunks and conversation history, and browser speech synthesis to read tutor replies. The first milestone is turn-based text chat, not realtime voice.

To set it up, install Ollama, pull `qwen2.5:1.5b` and `nomic-embed-text`, configure the `OLLAMA_*` variables in `.env`, apply the Prisma migration, then start the API and web app. Follow [AI Speaking Partner setup](docs/ai-speaking/setup.md), [architecture](docs/ai-speaking/overview.md), and [developer workflow](docs/ai-speaking/workflow.md).
