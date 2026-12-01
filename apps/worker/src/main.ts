import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaPg } from '@prisma/adapter-pg';
import { LessonStatus, PrismaClient } from '../../../libs/database/generated/client';

interface TranscribeJobData {
  lessonId: string;
  storageKey: string;
  language?: string;
}
interface AiTranscript {
  language: string;
  provider: string;
  durationMs: number;
  segments: Array<{ startMs: number; endMs: number; text: string; words?: Array<{ text: string; startMs: number; endMs: number }> }>;
}

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });
const connection = new IORedis({
  host: process.env.REDIS_HOST ?? 'localhost',
  port: Number(process.env.REDIS_PORT ?? 6379),
  password: process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null,
});

async function transcribe(job: Job<TranscribeJobData>): Promise<{ lessonId: string; segmentCount: number }> {
  const { lessonId, storageKey, language } = job.data;
  await prisma.lesson.update({ where: { id: lessonId }, data: { status: LessonStatus.PROCESSING, errorMessage: null } });

  try {
    if (basename(storageKey) !== storageKey) throw new Error('Invalid audio storage key');
    const storageRoot = process.env.LOCAL_STORAGE_PATH ?? './storage';
    const audioPath = join(storageRoot, storageKey);
    const audio = await readFile(audioPath);
    const form = new FormData();
    form.append('file', new Blob([audio.buffer.slice(audio.byteOffset, audio.byteOffset + audio.byteLength) as ArrayBuffer]), storageKey);
    if (language) form.append('language', language);

    const aiUrl = process.env.AI_SERVICE_URL ?? 'http://localhost:8001';
    const response = await fetch(`${aiUrl}/v1/transcriptions`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(Number(process.env.AI_SERVICE_TIMEOUT_MS ?? 600000)),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`AI service returned ${response.status}: ${detail.slice(0, 500)}`);
    }

    const result = (await response.json()) as AiTranscript;
    if (!Array.isArray(result.segments) || result.segments.length === 0) {
      throw new Error('AI service returned an empty transcript');
    }
    const segments = result.segments.map((segment, sequence) => ({
      sequence,
      startMs: Math.max(0, Math.round(segment.startMs)),
      endMs: Math.max(0, Math.round(segment.endMs)),
      text: segment.text.trim(),
      words: (segment.words ?? []).map(word => ({ text: word.text.trim(), startMs: Math.max(0, Math.round(word.startMs)), endMs: Math.max(0, Math.round(word.endMs)) })).filter(word => word.text.length > 0 && word.endMs >= word.startMs),
    })).filter(segment => segment.text.length > 0 && segment.endMs >= segment.startMs);
    if (segments.length === 0) throw new Error('AI service returned no valid transcript segments');

    await prisma.transcript.upsert({
      where: { lessonId },
      create: {
        lessonId,
        language: result.language,
        provider: result.provider,
        segments: { create: segments },
      },
      update: {
        language: result.language,
        provider: result.provider,
        segments: { deleteMany: {}, create: segments },
      },
    });
    await prisma.lesson.update({
      where: { id: lessonId },
      data: { status: LessonStatus.READY, durationMs: result.durationMs, errorMessage: null },
    });
    return { lessonId, segmentCount: segments.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown transcription error';
    await prisma.lesson.update({
      where: { id: lessonId },
      data: { status: LessonStatus.FAILED, errorMessage: message.slice(0, 1000) },
    });
    throw error;
  }
}

const worker = new Worker<TranscribeJobData>(
  'audio-processing',
  async job => {
    if (job.name !== 'transcribe-audio') throw new Error(`Unsupported job type: ${job.name}`);
    return transcribe(job);
  },
  { connection, concurrency: Number(process.env.WORKER_CONCURRENCY ?? 1), lockDuration: 15 * 60 * 1000 },
);

worker.on('completed', (job, result) => console.log(`Job ${job.id} completed`, result));
worker.on('failed', (job, error) => console.error(`Job ${job?.id} failed`, error));

async function shutdown(): Promise<void> {
  await worker.close();
  await connection.quit();
  await prisma.$disconnect();
}
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
console.log('Listening Lab audio worker started; queue: audio-processing');
