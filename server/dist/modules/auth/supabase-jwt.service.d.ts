import { JWTPayload } from 'jose';
import { ConfigService } from '@nestjs/config';
export declare class SupabaseJwtService {
    private readonly config;
    private readonly jwks;
    private readonly hsSecret;
    constructor(config: ConfigService);
    verify(token: string): Promise<JWTPayload>;
}
