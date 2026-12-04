import { Global, Module } from '@nestjs/common';
import { DbService } from './db.service';

// One pool for the whole app: chat, Telegram webhook and /health/db share it.
@Global()
@Module({
  providers: [DbService],
  exports: [DbService],
})
export class DbModule {}
