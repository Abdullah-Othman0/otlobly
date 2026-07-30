"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupabaseJwtService = void 0;
const common_1 = require("@nestjs/common");
const jose_1 = require("jose");
const config_1 = require("@nestjs/config");
let SupabaseJwtService = class SupabaseJwtService {
    config;
    jwks;
    hsSecret;
    constructor(config) {
        this.config = config;
        const url = config.get('supabase.url') ?? '';
        const secret = config.get('supabase.jwtSecret') ?? '';
        this.jwks = url
            ? (0, jose_1.createRemoteJWKSet)(new URL(`${url}/auth/v1/.well-known/jwks.json`))
            : null;
        this.hsSecret = secret ? new TextEncoder().encode(secret) : null;
    }
    async verify(token) {
        if (this.hsSecret) {
            const { payload } = await (0, jose_1.jwtVerify)(token, this.hsSecret, {
                algorithms: ['HS256'],
            });
            return payload;
        }
        if (this.jwks) {
            const { payload } = await (0, jose_1.jwtVerify)(token, this.jwks, {
                algorithms: ['RS256'],
            });
            return payload;
        }
        throw new common_1.ServiceUnavailableException('no jwt verifier configured');
    }
};
exports.SupabaseJwtService = SupabaseJwtService;
exports.SupabaseJwtService = SupabaseJwtService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], SupabaseJwtService);
//# sourceMappingURL=supabase-jwt.service.js.map