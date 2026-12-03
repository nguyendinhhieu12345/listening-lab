# AI service
FastAPI boundary for audio normalization, speech recognition and alignment.
```bash
python -m venv .venv
# Activate .venv
pip install -e ".[dev,whisper]"
uvicorn listening_lab_ai.main:app --reload --port 8001
```
Health: `GET /health`. The `POST /v1/transcriptions` route accepts multipart audio and returns timestamped transcript segments. The model is loaded lazily on the first request and kept in the AI service process. Install FFmpeg for local audio processing.
