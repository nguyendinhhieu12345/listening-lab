import { Module } from '@nestjs/common';
import { ConversationService } from './conversation.service';
import { KnowledgeService } from './knowledge.service';
import { OllamaService } from './ollama.service';
import { SpeakingController } from './speaking.controller';

@Module({
  controllers: [SpeakingController],
  providers: [OllamaService, KnowledgeService, ConversationService],
})
export class SpeakingModule {}
