import { Module } from '@nestjs/common';
import { ConversationService } from './conversation.service';
import { KnowledgeService } from './knowledge.service';
import { OllamaService } from './ollama.service';
import { SpeakingController } from './speaking.controller';
import { VoiceService } from './voice.service';

@Module({
  controllers: [SpeakingController],
  providers: [OllamaService, KnowledgeService, ConversationService, VoiceService],
})
export class SpeakingModule {}
