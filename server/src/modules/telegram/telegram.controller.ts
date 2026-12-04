import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';
import { timingSafeEqual } from 'node:crypto';
import { IsPublic } from '../auth/is-public.decorator';
import { TelegramService } from './telegram.service';

interface TelegramUpdate {
  callback_query?: {
    id: string;
    data?: string;
    message?: { message_id: number; chat: { id: number | string } };
  };
  message?: { chat: { id: number | string } };
}

const sameSecret = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

// Telegram calls this with the secret it was given at setWebhook. No user
// JWT exists here, so the secret header is the only proof of origin.
@Controller('telegram')
export class TelegramController {
  constructor(
    private readonly telegram: TelegramService,
    private readonly config: ConfigService,
  ) {}

  @IsPublic()
  @SkipThrottle()
  @Post('webhook')
  @HttpCode(200)
  async webhook(
    @Headers('x-telegram-bot-api-secret-token') secret: string | undefined,
    @Body() update: TelegramUpdate,
  ): Promise<{ ok: true }> {
    const expected = this.config.get<string>('telegram.webhookSecret') ?? '';
    if (!expected || !secret || !sameSecret(secret, expected)) {
      throw new UnauthorizedException();
    }

    const cq = update.callback_query;
    if (cq?.data && cq.message) {
      await this.telegram.handleButton({
        callbackId: cq.id,
        chatId: String(cq.message.chat.id),
        messageId: cq.message.message_id,
        data: cq.data,
      });
    } else if (update.message?.chat?.id !== undefined) {
      await this.telegram.replyWithChatId(String(update.message.chat.id));
    }
    // Always 200 for a verified call: anything else makes Telegram retry.
    return { ok: true };
  }
}
