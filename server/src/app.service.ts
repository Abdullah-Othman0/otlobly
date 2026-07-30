import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  health(): { ok: true; ts: number } {
    return { ok: true, ts: Date.now() };
  }
}
