# Development setup
1. Install Node.js 22+, pnpm 10+ and Python 3.11+.
2. Copy `.env.example` to `.env`.
3. Start dependencies: `docker compose up -d postgres redis`.
4. Install JS packages: `pnpm install`.
5. Generate Prisma Client: `pnpm db:generate`.
6. Start API/web/worker in separate terminals: `pnpm nx serve api`, `pnpm nx serve web`, `pnpm nx serve worker`.
7. Start AI service from `services/ai-service`: `pip install -e .` then `uvicorn listening_lab_ai.main:app --reload --port 8001`.

The worker currently demonstrates queue connectivity and an AI health probe. Transcription is intentionally not implemented until secure storage and model lifecycle are added. Compose credentials are development-only.
