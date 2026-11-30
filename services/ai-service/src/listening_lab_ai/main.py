from fastapi import FastAPI
from listening_lab_ai.routes.health import router as health_router
from listening_lab_ai.routes.transcription import router as transcription_router

app = FastAPI(title="Listening Lab AI Service", version="0.1.0")
app.include_router(health_router)
app.include_router(transcription_router, prefix="/v1")
