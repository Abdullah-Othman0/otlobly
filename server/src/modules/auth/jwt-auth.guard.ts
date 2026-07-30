import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { SupabaseJwtService } from './supabase-jwt.service';
import { IS_PUBLIC_KEY } from './is-public.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: SupabaseJwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx
      .switchToHttp()
      .getRequest<Request & { user?: { id: string; email?: string } }>();
    const auth = req.headers['authorization'] ?? req.headers['Authorization'];
    if (typeof auth !== 'string' || !auth.toLowerCase().startsWith('bearer ')) {
      throw new UnauthorizedException('missing bearer token');
    }
    const token = auth.slice(7).trim();
    if (!token) throw new UnauthorizedException('empty token');

    try {
      const payload = await this.jwt.verify(token);
      // ponytail: user_id never trusted from body; always from verified JWT
      req.user = {
        id: String(payload.sub ?? ''),
        email: typeof payload.email === 'string' ? payload.email : undefined,
      };
      if (!req.user.id) throw new UnauthorizedException('invalid subject');
      return true;
    } catch {
      throw new UnauthorizedException('invalid token');
    }
  }
}
