import { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SupabaseJwtService } from './supabase-jwt.service';
export declare class JwtAuthGuard implements CanActivate {
    private readonly jwt;
    private readonly reflector;
    constructor(jwt: SupabaseJwtService, reflector: Reflector);
    canActivate(ctx: ExecutionContext): Promise<boolean>;
}
