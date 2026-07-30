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
exports.JwtAuthGuard = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const supabase_jwt_service_1 = require("./supabase-jwt.service");
const is_public_decorator_1 = require("./is-public.decorator");
let JwtAuthGuard = class JwtAuthGuard {
    jwt;
    reflector;
    constructor(jwt, reflector) {
        this.jwt = jwt;
        this.reflector = reflector;
    }
    async canActivate(ctx) {
        const isPublic = this.reflector.getAllAndOverride(is_public_decorator_1.IS_PUBLIC_KEY, [
            ctx.getHandler(),
            ctx.getClass(),
        ]);
        if (isPublic)
            return true;
        const req = ctx
            .switchToHttp()
            .getRequest();
        const auth = req.headers['authorization'] ?? req.headers['Authorization'];
        if (typeof auth !== 'string' || !auth.toLowerCase().startsWith('bearer ')) {
            throw new common_1.UnauthorizedException('missing bearer token');
        }
        const token = auth.slice(7).trim();
        if (!token)
            throw new common_1.UnauthorizedException('empty token');
        try {
            const payload = await this.jwt.verify(token);
            req.user = {
                id: String(payload.sub ?? ''),
                email: typeof payload.email === 'string' ? payload.email : undefined,
            };
            if (!req.user.id)
                throw new common_1.UnauthorizedException('invalid subject');
            return true;
        }
        catch {
            throw new common_1.UnauthorizedException('invalid token');
        }
    }
};
exports.JwtAuthGuard = JwtAuthGuard;
exports.JwtAuthGuard = JwtAuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [supabase_jwt_service_1.SupabaseJwtService,
        core_1.Reflector])
], JwtAuthGuard);
//# sourceMappingURL=jwt-auth.guard.js.map