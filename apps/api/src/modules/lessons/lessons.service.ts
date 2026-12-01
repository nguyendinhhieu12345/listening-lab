import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, NotFoundException } from '@nestjs/common';
import { LessonStatus } from '@prisma/client';
import { Queue } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';

export interface CreateLessonInput {
  title: string;
  originalName: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  language?: string;
}

@Injectable()
export class LessonsService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('audio-processing') private readonly audioQueue: Queue,
  ) {}

  async createAndQueue(input: CreateLessonInput) {
    const lesson = await this.prisma.lesson.create({
      data: {
        title: input.title,
        originalName: input.originalName,
        storageKey: input.storageKey,
        mimeType: input.mimeType,
        sizeBytes: BigInt(input.sizeBytes),
        status: LessonStatus.UPLOADED,
      },
    });

    let queuedJob: Awaited<ReturnType<Queue['add']>> | undefined;
    try {
      const job = await this.audioQueue.add(
        'transcribe-audio',
        { lessonId: lesson.id, storageKey: lesson.storageKey, language: input.language },
        {
          jobId: `transcribe-${lesson.id}`,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: 100,
          removeOnFail: 500,
        },
      );
      queuedJob = job;
      await this.prisma.lesson.update({
        where: { id: lesson.id },
        data: { status: LessonStatus.PROCESSING },
      });
      return { id: lesson.id, title: lesson.title, status: LessonStatus.PROCESSING, jobId: String(job.id) };
    } catch (error) {
      await queuedJob?.remove().catch(() => undefined);
      await this.prisma.lesson.delete({ where: { id: lesson.id } });
      throw error;
    }
  }

  async findById(id: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        originalName: true,
        mimeType: true,
        durationMs: true,
        status: true,
        errorMessage: true,
        createdAt: true,
        updatedAt: true,
        transcript: {
          select: {
            language: true,
            provider: true,
            segments: {
              orderBy: { sequence: 'asc' },
              select: { id: true, sequence: true, startMs: true, endMs: true, text: true },
            },
          },
        },
      },
    });
    if (!lesson) throw new NotFoundException(`Lesson ${id} was not found`);
    return lesson;
  }
}
