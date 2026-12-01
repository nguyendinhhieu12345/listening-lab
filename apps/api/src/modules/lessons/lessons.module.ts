import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { LessonsController } from './lessons.controller';
import { LessonsService } from './lessons.service';

@Module({
  imports: [BullModule.registerQueue({ name: 'audio-processing' })],
  controllers: [LessonsController],
  providers: [LessonsService],
})
export class LessonsModule {}
