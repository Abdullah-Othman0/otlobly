import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { IsPublic } from './modules/auth/is-public.decorator';

@Controller('health')
export class AppController {
  constructor(private readonly appService: AppService) {}

  @IsPublic()
  @Get()
  health(): { ok: true; ts: number } {
    return this.appService.health();
  }
}
