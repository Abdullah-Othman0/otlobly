import { Module, Global } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtStrategy } from './jwt.strategy';
import { SupabaseJwtService } from './supabase-jwt.service';

@Global()
@Module({
  providers: [
    SupabaseJwtService,
    JwtStrategy,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
  exports: [SupabaseJwtService],
})
export class AuthModule {}
