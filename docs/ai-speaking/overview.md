# AI Speaking Partner — architecture and workflow

## Goal

Build a local-first English conversation tutor for Listening Lab. The first milestone supports CEFR level and topic selection, turn-based text conversation, RAG retrieval, correction feedback, conversation persistence and browser text-to-speech. It is not a realtime audio-to-audio assistant yet.

## Architecture

```text
Angular Speaking Room
       | HTTP /api/v1/speaking
       v
NestJS SpeakingModule
       |                         \
       v                          v
ConversationService          KnowledgeService
       |                          |
       |                          +-- Ollama /api/embed
       |                          +-- PostgreSQL KnowledgeChunk
       |
       +-- Retrieve top chunks filtered by CEFR + topic
       +-- Build tutor prompt + recent conversation history
       +-- Ollama /api/chat
       +-- Persist user/assistant messages and feedback
       v
Angular renders correction; browser SpeechSynthesis reads AI response
```

## Main components

- OllamaService: one provider boundary for local embeddings and chat generation.
- KnowledgeService: starter knowledge seeding, document chunking, embedding persistence and cosine retrieval.
- ConversationService: session lifecycle, retrieval-augmented prompt construction and feedback persistence.
- SpeakingController: health, knowledge ingestion/search and conversation endpoints.
- Angular SpeakingRoomComponent: setup, chat transcript, correction panel and read-aloud control.

## Retrieval workflow

1. A knowledge document is split into chunks of up to roughly 900 characters.
2. Ollama's embedding model converts each chunk into a numeric vector.
3. PostgreSQL stores content and serialized embedding with CEFR level, topic, category and source metadata.
4. For each learner turn, the query is embedded.
5. Candidate chunks are filtered by the session level and topic.
6. The API computes cosine similarity and selects up to five chunks.
7. Selected notes are added to the tutor system prompt.

The initial implementation stores vectors as JSON text and ranks at most 500 candidates in application memory. This avoids introducing pgvector during the first milestone. Move to pgvector when the knowledge base grows.

## Conversation workflow

1. The learner chooses level, topic and practice mode.
2. The API creates a conversation session.
3. The learner submits a text turn.
4. The API retrieves relevant knowledge and recent chat history.
5. Ollama returns structured JSON: reply, correction, Vietnamese explanation, better expression, vocabulary and next question.
6. The API stores both the learner turn and tutor response.
7. Angular displays feedback and can read the response using browser speech synthesis.

## Current limitations

- Turn-based text input, not microphone streaming.
- Browser SpeechSynthesis is used for playback; voice availability depends on OS/browser.
- Ollama must be running locally and both configured models must be downloaded.
- No authentication or per-user ownership yet. Keep the service on localhost.
- Cosine search is an MVP implementation, not a replacement for an indexed vector database at scale.
- LLM feedback can be wrong; it is learning assistance, not a formal proficiency assessment.
