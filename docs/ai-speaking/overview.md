# AI Speaking Partner — architecture and workflow

## Goal

Build a local-first English tutor with CEFR/topic-aware conversation, correction feedback, Vietnamese explanations, RAG knowledge and dictation practice. Current conversation requests are HTTP request/response (not token-streaming or realtime voice). Browser SpeechSynthesis reads the assistant response after it is generated.

## Architecture

```text
Angular Speaking Room -> NestJS SpeakingModule -> ConversationService
                                               -> KnowledgeService -> Ollama embeddings + PostgreSQL
                                               -> Ollama chat model -> persisted feedback
Angular Dictation page -> bundled CEFR/topic exercises -> browser SpeechSynthesis
```

## RAG workflow

1. Seed documents are split into chunks and embedded by `nomic-embed-text`.
2. PostgreSQL stores content, CEFR level, topic and the serialized embedding.
3. Each conversation turn embeds the learner query, filters candidates by level/topic and ranks up to 500 candidates using cosine similarity.
4. The top five chunks are inserted into the tutor prompt.
5. The API stores the learner message, assistant reply and feedback metadata.

The current MVP stores vectors as JSON text and ranks candidates in application memory. Evaluate retrieval with fixed A1/A2 prompts before considering pgvector.

## Conversation workflow

1. Select CEFR level, topic and practice style.
2. Create a persisted conversation session.
3. Send a learner text turn.
4. Retrieve matching knowledge and recent conversation history.
5. Ollama returns JSON containing reply, correction, Vietnamese explanation, better expression, vocabulary and a follow-up question.
6. Persist the turn and render feedback in Angular.

## Latency controls

- Keep the chat and embedding models loaded for 30 minutes to reduce repeated cold starts.
- Limit generation context to 2048 tokens and response length to 160 tokens for this short-turn tutor.
- Keep answers short and ask one follow-up question.
- The first request after starting Ollama can still be slower while the model is loaded into RAM/VRAM.
- Current endpoint still waits for the complete JSON response. Token streaming is a separate next milestone; these settings improve average latency but do not make output realtime.

## Dictation workflow

The Dictation page supports word-by-word typing exercises grouped by A1/A2/B1 and topic. It uses browser SpeechSynthesis for sentence and current-word playback. The initial exercise set is bundled in `apps/web/src/app/features/dictation/dictation.component.ts`.

## Current limitations

- Speaking is text-turn based; microphone input and audio-to-audio realtime conversation are not implemented yet.
- Dictation is a small starter dataset, not yet generated from the learner's uploaded MP3 lessons.
- Browser voices depend on the OS and browser.
- Keep the API local until authentication and rate limiting are implemented.
- LLM feedback and speech synthesis are learning aids, not formal assessments.
