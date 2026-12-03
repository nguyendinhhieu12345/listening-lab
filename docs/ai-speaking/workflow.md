# Developer workflow — AI Speaking and Dictation

## Feature workflow

1. Keep the feature isolated on `feature/ai-speaking-rag`; do not change main directly.
2. Keep all Ollama calls inside `OllamaService`.
3. Keep retrieval, chunking and vector ranking inside `KnowledgeService`.
4. Keep conversation prompts, persistence and response parsing inside `ConversationService`.
5. Expose regular JSON and streamed SSE endpoints through `SpeakingController`.
6. Keep Angular Speaking and Dictation as separate standalone feature folders.
7. Update docs whenever routes, environment variables, models or limitations change.

## Main files

| Concern | File |
|---|---|
| Ollama chat, embedding and token streaming | apps/api/src/modules/speaking/ollama.service.ts |
| RAG ingestion and retrieval | apps/api/src/modules/speaking/knowledge.service.ts |
| Conversation orchestration | apps/api/src/modules/speaking/conversation.service.ts |
| Speaking API and SSE | apps/api/src/modules/speaking/speaking.controller.ts |
| Speaking UI | apps/web/src/app/features/speaking/ |
| Dictation UI and starter exercises | apps/web/src/app/features/dictation/ |
| Routes and navigation | apps/web/src/app/app.routes.ts and app.component.ts |
| Setup | docs/ai-speaking/setup.md |

## Latency strategy

- Use Ollama `keep_alive: 30m` to avoid unloading the model between turns.
- Use a short context window and generation limit for short A1/A2 practice turns.
- Stream Ollama NDJSON chunks through an SSE endpoint so the learner sees the reply while it is generated.
- Keep retrieval candidate count and conversation history bounded.
- Do not claim realtime audio: current streaming is text-token streaming only.

## RAG evaluation

Use the same test queries for every change. For each query, record selected level/topic, expected source chunk, top retrieved title and cosine score. Include relevant and irrelevant queries, and verify level/topic filters. Do not tune prompts based only on one successful conversation.

## Dictation content

Add a unique item to the `ITEMS` array in `dictation.component.ts`. Keep A1 sentences short and familiar; increase grammar and clause complexity gradually at A2 and B1. Current audio is browser SpeechSynthesis, not recorded native audio.

## Remaining milestones

1. Add microphone capture and Faster-Whisper transcription.
2. Add speech recognition feedback per sentence and pronunciation/accuracy scoring.
3. Expand dictation sets and connect them to uploaded lesson transcripts.
4. Add conversation history/resume and learner progress.
5. Evaluate retrieval quality and move to pgvector if the corpus becomes large.
6. Add authentication and rate limiting before public deployment.
