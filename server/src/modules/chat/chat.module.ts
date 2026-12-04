import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { LlmService } from './llm.service';
import { ActionsService } from './agent/actions.service';
import { DeciderService } from './agent/decider.service';
import { NarratorService } from './agent/narrator.service';
import { CatalogRepo } from './repos/catalog.repo';
import { ConversationRepo } from './repos/conversation.repo';
import { OrderRepo } from './repos/order.repo';
import { DeliveryRepo } from './repos/delivery.repo';
import { TelegramModule } from '../telegram/telegram.module';

@Module({
  imports: [TelegramModule],
  controllers: [ChatController],
  providers: [
    ChatService,
    LlmService,
    DeciderService,
    ActionsService,
    NarratorService,
    ConversationRepo,
    CatalogRepo,
    OrderRepo,
    DeliveryRepo,
  ],
})
export class ChatModule {}
