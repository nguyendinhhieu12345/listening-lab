import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Get,
  Param,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  Body,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { LessonsService } from './lessons.service';


const allowedMimeTypes = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
  'audio/webm',
]);

@Controller('lessons')
export class LessonsController {
  constructor(private readonly lessonsService: LessonsService) {}

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_request, _file, callback) => {
          const directory = process.env.LOCAL_STORAGE_PATH ?? './storage';
          mkdirSync(directory, { recursive: true });
          callback(null, directory);
        },
        filename: (_request, file, callback) => {
          const extension = extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
          callback(null, `${randomUUID()}${extension || '.audio'}`);
        },
      }),
      limits: { fileSize: Number(process.env.MAX_AUDIO_UPLOAD_BYTES ?? 100 * 1024 * 1024) },
      fileFilter: (_request, file, callback) => {
        if (!allowedMimeTypes.has(file.mimetype)) {
          callback(new BadRequestException('Unsupported audio format') as Error, false);
          return;
        }
        callback(null, true);
      },
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('title') title?: string,
    @Body('language') language?: string,
  ) {
    if (!file) throw new BadRequestException('Audio file is required (field name: file)');
    if (language && !/^[a-z]{2,3}(-[A-Z]{2})?$/.test(language)) {
      throw new BadRequestException('language must be a language code such as en or vi');
    }
    try {
      return await this.lessonsService.createAndQueue({
        title: title?.trim() || file.originalname.replace(/\.[^.]+$/, ''),
        originalName: file.originalname,
        storageKey: file.filename,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        language,
      });
    } catch (error) {
      const { unlink } = await import('node:fs/promises');
      await unlink(join(process.env.LOCAL_STORAGE_PATH ?? './storage', file.filename)).catch(() => undefined);
      throw error;
    }
  }


  @Get(':id/audio')
  async getAudio(@Param('id') id: string): Promise<StreamableFile> {
    const audio = await this.lessonsService.getAudio(id);
    try {
      await stat((audio.stream as ReturnType<typeof createReadStream>).path as string);
    } catch {
      throw new BadRequestException('Audio file is missing from local storage');
    }
    return new StreamableFile(audio.stream, {
      type: audio.mimeType,
      disposition: `inline; filename="${encodeURIComponent(audio.fileName)}"`,
    });
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.lessonsService.findById(id);
  }
}
