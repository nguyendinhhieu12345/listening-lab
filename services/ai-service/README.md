# AI service
FastAPI boundary for audio normalization, speech recognition and alignment.
```bash
python -m venv .venv
# Activate .venv
pip install -e ".[dev,whisper]"
uvicorn listening_lab_ai.main:app --reload --port 8001
```
Health: `GET /health`. Transcription route intentionally returns 501 until storage and model lifecycle are configured. Install FFmpeg for local audio processing.
