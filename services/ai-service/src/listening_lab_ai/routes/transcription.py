import os
import tempfile
from pathlib import Path
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

router = APIRouter(tags=["transcription"])
_model: Any | None = None


def _get_model() -> Any:
    global _model
    if _model is None:
        try:
            from faster_whisper import WhisperModel
        except ImportError as exc:
            raise RuntimeError("Install the AI service dependencies including faster-whisper") from exc
        model_size = os.getenv("WHISPER_MODEL", "small")
        device = os.getenv("WHISPER_DEVICE", "cpu")
        compute_type = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
        _model = WhisperModel(model_size, device=device, compute_type=compute_type)
    return _model


def _run_transcription(audio_path: str, language: str | None) -> dict[str, Any]:
    model = _get_model()
    segments_iter, info = model.transcribe(
        audio_path,
        language=language,
        beam_size=5,
        vad_filter=True,
        word_timestamps=True,
    )
    segments = []
    for item in segments_iter:
        text = item.text.strip()
        if not text:
            continue
        segments.append({
            "startMs": round(item.start * 1000),
            "endMs": round(item.end * 1000),
            "text": text,
            "words": [
                {
                    "text": word.word.strip(),
                    "startMs": round(word.start * 1000),
                    "endMs": round(word.end * 1000),
                }
                for word in (item.words or [])
                if word.word.strip()
            ],
        })
    return {
        "language": info.language,
        "provider": f"faster-whisper:{os.getenv('WHISPER_MODEL', 'small')}",
        "durationMs": round(info.duration * 1000),
        "segments": segments,
    }


@router.post("/transcriptions")
async def create_transcription(
    file: UploadFile = File(...),
    language: str | None = Form(default=None),
) -> dict[str, Any]:
    suffix = Path(file.filename or "audio.mp3").suffix or ".audio"
    temp_path: str | None = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as temp_file:
            temp_path = temp_file.name
            total_bytes = 0
            max_bytes = int(os.getenv("MAX_AUDIO_UPLOAD_BYTES", str(100 * 1024 * 1024)))
            while chunk := await file.read(1024 * 1024):
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise HTTPException(status_code=413, detail="Audio file is too large")
                temp_file.write(chunk)
        if total_bytes == 0:
            raise HTTPException(status_code=400, detail="Audio file is empty")
        return await run_in_threadpool(_run_transcription, temp_path, language)
    except HTTPException:
        raise
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Unable to transcribe audio: {exc}") from exc
    finally:
        await file.close()
        if temp_path:
            Path(temp_path).unlink(missing_ok=True)
