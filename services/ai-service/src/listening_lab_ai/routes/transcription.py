from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
router = APIRouter(tags=["transcription"])
class TranscriptionRequest(BaseModel):
    audio_path: str = Field(..., description="Path accessible to the AI service")
    language: str | None = Field(default=None, min_length=2, max_length=10)
@router.post("/transcriptions")
async def create_transcription(payload: TranscriptionRequest) -> dict[str, str]:
    # Scaffold only. Add storage authorization and model lifecycle before production use.
    raise HTTPException(status_code=501, detail="Transcription pipeline is not configured yet")
