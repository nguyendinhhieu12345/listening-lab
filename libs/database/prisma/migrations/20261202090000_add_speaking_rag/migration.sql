CREATE TYPE "ConversationRole" AS ENUM ('USER', 'ASSISTANT');
CREATE TABLE "KnowledgeChunk" (
"id" TEXT NOT NULL, "sourceKey" TEXT NOT NULL, "title" TEXT NOT NULL, "content" TEXT NOT NULL,
"level" TEXT NOT NULL, "topic" TEXT NOT NULL, "category" TEXT NOT NULL DEFAULT 'general',
"source" TEXT NOT NULL DEFAULT 'manual', "chunkIndex" INTEGER NOT NULL DEFAULT 0,
"embedding" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
"updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "KnowledgeChunk_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "KnowledgeChunk_sourceKey_key" ON "KnowledgeChunk"("sourceKey");
CREATE INDEX "KnowledgeChunk_level_topic_idx" ON "KnowledgeChunk"("level", "topic");
CREATE TABLE "ConversationSession" (
"id" TEXT NOT NULL, "level" TEXT NOT NULL, "topic" TEXT NOT NULL, "mode" TEXT NOT NULL DEFAULT 'teacher',
"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
CONSTRAINT "ConversationSession_pkey" PRIMARY KEY ("id"));
CREATE TABLE "ConversationMessage" (
"id" TEXT NOT NULL, "sessionId" TEXT NOT NULL, "role" "ConversationRole" NOT NULL,
"content" TEXT NOT NULL, "feedback" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
CONSTRAINT "ConversationMessage_pkey" PRIMARY KEY ("id"));
CREATE INDEX "ConversationMessage_sessionId_createdAt_idx" ON "ConversationMessage"("sessionId", "createdAt");
ALTER TABLE "ConversationMessage" ADD CONSTRAINT "ConversationMessage_sessionId_fkey"
FOREIGN KEY ("sessionId") REFERENCES "ConversationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
