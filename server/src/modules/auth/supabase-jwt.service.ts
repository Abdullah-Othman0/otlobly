import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, JWTPayload } from 'jose';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SupabaseJwtService {
  // ponytail: JWKS cached by jose; HS256 fallback when SUPABASE_JWT_SECRET set
  private readonly jwks: ReturnType<typeof createRemoteJWKSet> | null;
  private readonly hsSecret: Uint8Array | null;

  constructor(private readonly config: ConfigService) {
    const url = config.get<string>('supabase.url') ?? '';
    const secret = config.get<string>('supabase.jwtSecret') ?? '';
    this.jwks = url
      ? createRemoteJWKSet(new URL(`${url}/auth/v1/.well-known/jwks.json`))
      : null;
    this.hsSecret = secret ? new TextEncoder().encode(secret) : null;
  }

  async verify(token: string): Promise<JWTPayload> {
    if (this.hsSecret) {
      try {
        const { payload } = await jwtVerify(token, this.hsSecret, {
          algorithms: ['HS256'],
        });
        return payload;
      } catch (e) {
        // ponytail: Supabase asymmetric signing keys sign ES256/RS256 —
        // fall through to JWKS instead of 401-ing the whole app on rotation
        if (!this.jwks) throw e;
      }
    }
    if (this.jwks) {
      const { payload } = await jwtVerify(token, this.jwks, {
        algorithms: ['RS256', 'ES256'],
      });
      return payload;
    }
    throw new ServiceUnavailableException('no jwt verifier configured');
  }
}
