# Database overview
The initial Prisma schema includes Lesson, Transcript, TranscriptSegment, Exercise and Recording.
- One transcript per lesson in the initial model.
- Segment timestamps are milliseconds and ordered per transcript.
- Exercise payload is JSON to support Cloze, Shadowing and Repeat variants.
- Recording rows store metadata and storage keys, not binary content.
- Authentication and user ownership are a planned next milestone.
