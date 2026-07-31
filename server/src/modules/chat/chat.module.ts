import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { LlmService } from './llm.service';
import { DbService } from './db.service';
import { EmbeddingService } from './embedding.service';
import { ActionsService } from './agent/actions.service';
import { DeciderService } from './agent/decider.service';
import { NarratorService } from './agent/narrator.service';
import { CatalogRepo } from './repos/catalog.repo';
import { ConversationRepo } from './repos/conversation.repo';
import { OrderRepo } from './repos/order.repo';

@Module({
  controllers: [ChatController],
  providers: [
    ChatService,
    LlmService,
    DbService,
    EmbeddingService,
    DeciderService,
    ActionsService,
    NarratorService,
    ConversationRepo,
    CatalogRepo,
    OrderRepo,
  ],
})
export class ChatModule {}
