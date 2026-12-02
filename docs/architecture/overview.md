# Architecture overview

- Angular web: UI, audio playback, synchronized transcript, exercises and browser recording.
- NestJS API: validation, authorization, lesson metadata, upload coordination and job enqueueing.
- PostgreSQL: durable application data, accessed server-side through Prisma.
- Redis/BullMQ: asynchronous job transport, retries and backoff.
- Node worker: consumes jobs, coordinates storage and AI service calls.
- Python AI service: audio probing/normalization, speech recognition and alignment.

## Audio pipeline
1. Client uploads audio through an API-controlled upload workflow.
2. API creates a Lesson record and queues processing.
3. Worker validates the stored object and invokes the AI service.
4. AI service returns timestamped transcript segments.
5. Worker persists results and updates lesson status.
6. Web app displays transcript segments synchronized to playback.

## Constraints
- Never expose database or storage credentials to the browser.
- Enforce file size, MIME type, duration and ownership limits.
- Use idempotent jobs and bounded retries.
- Keep original uploads immutable and derivatives separate.
- Validate AI timestamps and treat transcript text as untrusted input.
- Keep model weights and user audio out of Git.

## AI Speaking Partner (feature branch)
The `feature/ai-speaking-rag` branch adds a local-first Speaking module. Angular calls NestJS; the API uses Ollama for chat and embeddings, retrieves CEFR/topic-filtered knowledge chunks from PostgreSQL, and persists conversation sessions and messages. See `docs/ai-speaking/` for architecture, setup and workflow. The current MVP is turn-based text chat with browser TTS, not realtime voice.
