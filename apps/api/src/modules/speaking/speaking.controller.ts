import { BadRequestException, Body, Controller, Get, Param, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ConversationService } from './conversation.service';
import { KnowledgeInput, KnowledgeService } from './knowledge.service';
import { OllamaService } from './ollama.service';
import { VoiceService } from './voice.service';

@Controller('speaking')
export class SpeakingController {
  constructor(
    private readonly conversations: ConversationService,
    private readonly knowledge: KnowledgeService,
    private readonly ollama: OllamaService,
    private readonly voice: VoiceService,
  ) {}

  @Get('health') health() { return this.ollama.health(); }
  @Post('voice/transcribe')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } }))
  transcribeVoice(@UploadedFile() file: Express.Multer.File | undefined, @Body('language') language?: string) {
    if (!file) throw new BadRequestException('Audio recording is required');
    if (language && !['en', 'vi'].includes(language)) throw new BadRequestException('language must be en or vi');
    return this.voice.transcribe(file, language ?? 'en');
  }
  @Post('knowledge/seed') seedKnowledge() { return this.knowledge.seed(); }
  @Post('knowledge/ingest')
  ingestKnowledge(@Body() body: { documents?: KnowledgeInput[]; source?: string }) {
    if (!body.documents) throw new BadRequestException('documents is required');
    return this.knowledge.ingest(body.documents, body.source ?? 'manual');
  }
  @Get('knowledge/search')
  searchKnowledge(@Query('q') query: string, @Query('level') level = 'A1', @Query('topic') topic?: string) {
    return this.knowledge.search(query, level, topic);
  }
  @Get('conversations') listConversations() { return this.conversations.listSessions(); }
  @Post('conversations')
  createConversation(@Body() body: { level?: string; topic?: string; mode?: string }) { return this.conversations.createSession(body); }
  @Get('conversations/:id') getConversation(@Param('id') id: string) { return this.conversations.getSession(id); }
  @Post('conversations/:id/turn')
  sendTurn(@Param('id') id: string, @Body() body: { message?: string }) {
    if (!body.message?.trim()) throw new BadRequestException('message is required');
    return this.conversations.sendTurn(id, body.message);
  }
  @Post('conversations/:id/turn/stream')
  async streamTurn(@Param('id') id: string, @Body() body: { message?: string }, @Res() response: any) {
    if (!body.message?.trim()) throw new BadRequestException('message is required');
    response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    response.setHeader('Cache-Control', 'no-cache, no-transform');
    response.setHeader('Connection', 'keep-alive');
    response.flushHeaders?.();
    try {
      const result = await this.conversations.sendTurn(id, body.message, (token) => {
        response.write('data: ' + JSON.stringify({ type: 'token', token }) + '\n\n');
      });
      response.write('data: ' + JSON.stringify({ type: 'done', result }) + '\n\n');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI response failed';
      response.write('data: ' + JSON.stringify({ type: 'error', message }) + '\n\n');
    } finally { response.end(); }
  }
}
