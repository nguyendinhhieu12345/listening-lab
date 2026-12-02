# Developer workflow — AI Speaking Partner

## Feature delivery workflow

1. Inspect the existing architecture before changing shared infrastructure.
2. Create an isolated branch from latest main: feature/ai-speaking-rag.
3. Define the retrieval contract: every knowledge chunk has CEFR level, topic, category, source and content.
4. Keep Ollama calls inside OllamaService; application services must not call Ollama endpoints directly.
5. Implement ingestion and retrieval in KnowledgeService: chunk, embed, persist and rank.
6. Implement conversation orchestration in ConversationService: retrieve context, construct tutor prompt, generate structured feedback and persist the turn.
7. Expose HTTP routes through SpeakingController.
8. Build the Angular experience as an isolated feature under features/speaking.
9. Document setup, architecture and limitations.
10. Run Prisma validation, typecheck, build and tests; inspect GitHub Actions before merging.

## Where to make changes

| Concern | Location |
|---|---|
| LLM and embedding provider | apps/api/src/modules/speaking/ollama.service.ts |
| Knowledge ingestion/retrieval | apps/api/src/modules/speaking/knowledge.service.ts |
| Conversation prompt/history | apps/api/src/modules/speaking/conversation.service.ts |
| HTTP API | apps/api/src/modules/speaking/speaking.controller.ts |
| Angular UI | apps/web/src/app/features/speaking/ |
| Database models | libs/database/prisma/schema.prisma |
| SQL migration | libs/database/prisma/migrations/ |
| Local configuration | .env.example and local .env |
| Architecture | docs/ai-speaking/overview.md |

## How to extend the knowledge base

- Prefer one concept per document.
- Keep content at one CEFR level.
- Use stable topic names such as Daily Life, Work, Hobbies and Travel.
- Include short examples and practice prompts.
- Avoid copying copyrighted books or paid course content into the repository.
- Re-ingest updated source material with the same source prefix to update its chunks.

## How to change the LLM

Change OLLAMA_CHAT_MODEL or implement another provider behind OllamaService. Do not put provider-specific logic into the controller or Angular component. Keep the structured tutor response contract stable.

## Quality checklist

- Does the tutor use vocabulary appropriate to the selected CEFR level?
- Does it correct only genuine errors?
- Is the Vietnamese explanation accurate and concise?
- Does it ask one follow-up question?
- Are retrieved chunks relevant to level and topic?
- Does the session persist messages?
- Does the feature work without an external API key?

## Next milestones

1. Add conversation history list and session resume UI.
2. Add microphone capture and route recorded turns through Faster-Whisper.
3. Add configurable TTS and playback controls.
4. Evaluate retrieval quality with a fixed A1/A2 question set.
5. Move JSON-vector ranking to pgvector when the corpus grows.
6. Add authentication and learner-specific progress before public deployment.
7. Consider LoRA fine-tuning only after collecting and evaluating a quality dataset.
