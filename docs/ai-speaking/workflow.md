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
- The speaking workflow now supports push-to-talk audio transcription through the local Faster-Whisper service. AI replies still stream as text and are read aloud with browser SpeechSynthesis; this is not realtime duplex audio.

## RAG evaluation

Use the same test queries for every change. For each query, record selected level/topic, expected source chunk, top retrieved title and cosine score. Include relevant and irrelevant queries, and verify level/topic filters. Do not tune prompts based only on one successful conversation.

## Dictation content

Add a unique item to the `ITEMS` array in `dictation.component.ts`. Keep A1 sentences short and familiar; increase grammar and clause complexity gradually at A2 and B1. Current audio is browser SpeechSynthesis, not recorded native audio.

## Remaining milestones

Completed in this milestone: push-to-talk microphone capture, local Faster-Whisper transcription, editable transcript before submission, and existing Ollama/RAG chat flow.

Remaining production milestones:
1. Add per-user authentication and ownership for sessions and lessons.
2. Persist and resume sessions from a conversation-history screen; store learner progress.
3. Add pronunciation/fluency scoring with aligned audio and transcript; do not present Whisper transcription as pronunciation scoring.
4. Expand dictation sets and connect them to uploaded lesson transcripts.
5. Build a repeatable RAG evaluation dataset, improve chunking/ranking and add citations to retrieved learning notes.
6. Move to pgvector when corpus size and query latency justify it.
7. Add rate limits, quotas, privacy controls and deployment hardening before public access.


## December 2026 UX update

- Dictation supports three target sizes: individual words, useful phrases/chunks, and complete sentences. It includes A1–C1 examples, level/topic filters, slow replay, full-sentence playback, accuracy tracking, and Vietnamese sentence meaning revealed after a successful complete answer or at the end of a set.
- AI Speaking has a dedicated **Start voice conversation** control. In supported browsers (Chrome/Edge), browser SpeechRecognition displays interim words while the learner speaks. When the learner finishes a turn, the app sends the recognized text to the local Ollama tutor, streams the answer text, reads the answer aloud, and reopens listening for the next turn.
- This is conversational turn-taking, not full-duplex streaming audio. Browser speech recognition may use a browser-vendor cloud service; Ollama chat inference remains local. Browser SpeechSynthesis provides the spoken response. Manual Faster-Whisper upload remains as a fallback when browser speech recognition is unavailable.
- Microphone permission is requested when the learner explicitly starts voice conversation. The UI shows listening, thinking, and speaking states and provides a visible stop control.


## December 3, 2026 — recording and playback reliability

- Shadowing can record a webcam video with microphone audio and replay it locally in the page. The recording is held in a browser object URL only; it is not uploaded or persisted and disappears when the page is reloaded.
- Sentence playback now waits for audio metadata before seeking to the selected segment start. It must play only the selected segment and stop at that segment's end; transcript, shadowing, comprehension and text-practice controls all use the same parent playback handler.
- Voice conversation now gates recognition during tutor thinking and speech. The microphone should only reopen after browser SpeechSynthesis finishes, preventing the tutor's own voice from being submitted as a learner turn.
- The Speaking panel shows the accumulated live recognition transcript, including interim words. Recognition accuracy and latency still depend on the browser speech-recognition implementation.
- Manual Record then transcribe stops its duration timer immediately, releases microphone tracks after recording, waits for transcription to finish, and appends each subsequent transcript to the existing draft rather than replacing it.
- These are frontend changes; verify camera/microphone permissions and media behavior in Chrome/Edge on the target machine. CI does not validate real hardware capture or browser echo behavior.
