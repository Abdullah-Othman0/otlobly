import { Injectable } from '@nestjs/common';
import { SupabaseJwtService } from './supabase-jwt.service';

@Injectable()
export class JwtStrategy {
  constructor(private readonly jwt: SupabaseJwtService) {}
}
