import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { DbService } from './db/db.service';
import { IsPublic } from './modules/auth/is-public.decorator';

@Controller('health')
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly db: DbService,
  ) {}

  // Render's probe: must stay up even when the DB is misconfigured.
  @IsPublic()
  @Get()
  health(): { ok: true; ts: number } {
    return this.appService.health();
  }

  // Uptime monitor target: touching Postgres keeps the free Supabase project
  // from pausing and pages you when the DB is actually down.
  @IsPublic()
  @Get('db')
  async healthDb(): Promise<{ ok: true; ts: number }> {
    await this.db.query('select 1', []);
    return this.appService.health();
  }
}
