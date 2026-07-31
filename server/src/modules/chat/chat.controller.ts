import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { ChatService } from './chat.service';
import { SendMessageDto } from './dto/send-message.dto';

// ponytail: ValidationPipe scoped to this controller, not global —
// /chat is the only route that needs DTO validation in v1
const validatePipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

@Controller('chat/sessions/:id/messages')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  @UsePipes(validatePipe)
  async send(
    @Param('id', ParseUUIDPipe) sessionId: string,
    @Body() dto: SendMessageDto,
    @Req() req: Request & { user?: { id: string; email?: string } },
  ) {
    if (!req.user?.id) {
      return {
        message: 'unauthorized',
        food: null,
        candidates: [],
        log_ids: [],
      };
    }
    return this.chat.send({
      userId: req.user.id,
      email: req.user.email,
      sessionId,
      content: dto.content,
      action: dto.action,
      args: dto.args,
      silent: dto.silent ?? false,
      // Half a coordinate is not a location; drop it rather than storing a
      // point on the equator.
      lat: dto.lng === undefined ? undefined : dto.lat,
      lng: dto.lat === undefined ? undefined : dto.lng,
    });
  }
}
