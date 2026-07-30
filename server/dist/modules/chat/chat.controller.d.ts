import { Request } from 'express';
import { ChatService } from './chat.service';
import { SendMessageDto } from './dto/send-message.dto';
export declare class ChatController {
    private readonly chat;
    constructor(chat: ChatService);
    send(sessionId: string, dto: SendMessageDto, req: Request & {
        user?: {
            id: string;
            email?: string;
        };
    }): Promise<import("./chat.service").SendMessageResult>;
}
