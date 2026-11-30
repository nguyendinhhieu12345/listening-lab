# Listening Lab

A personal English listening practice platform built around uploaded audio lessons.

## Project goals

Listening Lab helps learners improve listening comprehension and speaking through short audio lessons, synchronized transcripts, focused repetition, and speaking practice.

## Planned technology stack

| Area | Technology |
|---|---|
| Frontend | Angular, TypeScript |
| Backend API | NestJS, TypeScript |
| Monorepo | Nx, pnpm |
| Background jobs | Node.js, BullMQ |
| Queue and cache | Redis |
| Database | PostgreSQL, Prisma |
| AI service | Python, FastAPI |
| Speech recognition and alignment | faster-whisper, WhisperX |
| Audio processing | FFmpeg |
| Local infrastructure | Docker Compose |

## Planned features

- **Audio lessons:** upload and manage MP3 files.
- **Synchronized transcript:** display transcript segments with audio timestamps.
- **Cloze practice:** hide selected words and fill in the missing parts while listening.
- **Shadowing:** listen to a segment and repeat it aloud.
- **Repeat practice:** replay a sentence or selected time range.
- **Recording:** record and replay the learner's voice.
- **Learning progress:** track completed lessons and practice activity.

## High-level architecture

```text
Angular Web App
      |
      v
NestJS API -------- PostgreSQL
      |
      +------------ Redis / BullMQ
                           |
                           v
                      Node Worker
                           |
                           v
                    Python AI Service
                 (WhisperX / faster-whisper
                       / FFmpeg)
```

The API handles application workflows and data access. Long-running audio processing tasks are queued and handled by the worker, which communicates with the Python AI service.

## Repository structure (planned)

```text
apps/
  web/          # Angular application
  api/          # NestJS API
  worker/       # BullMQ background worker
services/
  ai-service/   # Python FastAPI service
libs/
  shared/       # Shared types and utilities
  database/     # Prisma schema and database client
  api-contracts/
  audio/
infrastructure/
  docker/
docs/
```

## Development status

This project is currently in its initial setup phase. The architecture and technology choices are documented here; application modules will be implemented incrementally.

## License

To be determined.
