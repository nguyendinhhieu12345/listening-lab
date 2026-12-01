ALTER TABLE "TranscriptSegment"
ADD COLUMN "words" JSONB NOT NULL DEFAULT '[]'::jsonb;
