import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { LlmService } from './llm.service';
import { DbService } from './db.service';

@Module({
  controllers: [ChatController],
  providers: [ChatService, LlmService, DbService],
})
export class ChatModule {}
