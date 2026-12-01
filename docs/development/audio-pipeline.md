# Audio upload and transcription pipeline

## Request flow

1. Send an audio file to `POST /api/v1/lessons/upload` as multipart field `file`.
2. NestJS validates the MIME type and upload size, writes the file under `LOCAL_STORAGE_PATH`, creates a Lesson row and enqueues `transcribe-audio` in BullMQ.
3. The worker reads the stored audio and forwards it to FastAPI at `POST /v1/transcriptions`.
4. FastAPI runs faster-whisper and returns language, duration and timestamped transcript segments.
5. The worker upserts Transcript and TranscriptSegment rows, then marks the Lesson READY. Failed attempts are retried by BullMQ; the lesson is marked FAILED if a processing attempt fails.

## API

### Upload

```bash
curl -X POST http://localhost:3000/api/v1/lessons/upload \
  -F "file=@./sample.mp3" \
  -F "title=English listening A1" \
  -F "language=en"
```

Example response:

```json
{"id":"lesson-id","title":"English listening A1","status":"PROCESSING","jobId":"transcribe-lesson-id"}
```

### Poll lesson and transcript

```bash
curl http://localhost:3000/api/v1/lessons/lesson-id
```

Poll until status is `READY`; transcript segments contain millisecond offsets. A `FAILED` lesson includes an `errorMessage`.

## Local setup

From the repository root:

```bash
cp .env.example .env
docker compose up -d postgres redis ai-service
pnpm install
pnpm db:generate
pnpm db:push
pnpm nx serve api
pnpm nx serve worker
pnpm nx serve web
```

The AI service is also available at `http://localhost:8001` when started through Compose. Its first transcription downloads the configured Whisper model.

In another terminal (only if you prefer running the AI service directly instead of Compose):

```bash
python -m venv .venv
# Activate the environment
pip install -e ./services/ai-service
uvicorn --app-dir services/ai-service/src listening_lab_ai.main:app --reload --port 8001
```

The first transcription downloads the configured Whisper model. Default model is `small`, CPU device and `int8` compute. Set `WHISPER_MODEL`, `WHISPER_DEVICE` and `WHISPER_COMPUTE_TYPE` to tune this for your hardware.

## Current boundaries

This is a local-development baseline. It does not yet include authentication, per-user authorization, cloud object storage, malware scanning, upload quotas, or a production-grade model-serving pool. Do not expose the API or AI service publicly before adding those controls. The API and worker must share the same local storage volume.
