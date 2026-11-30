FROM python:3.11-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
COPY pyproject.toml .
COPY src ./src
RUN pip install --no-cache-dir .
EXPOSE 8001
CMD ["uvicorn", "listening_lab_ai.main:app", "--host", "0.0.0.0", "--port", "8001"]
