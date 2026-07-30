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
exports.DbService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const pg_1 = require("pg");
let DbService = class DbService {
    config;
    pool = null;
    constructor(config) {
        this.config = config;
    }
    onModuleInit() {
        const url = this.config.get('supabase.databaseUrl') ?? '';
        if (!url)
            throw new common_1.ServiceUnavailableException('DATABASE_URL missing');
        this.pool = new pg_1.Pool({
            connectionString: url,
            max: 5,
            idleTimeoutMillis: 30_000,
        });
    }
    async onModuleDestroy() {
        if (this.pool)
            await this.pool.end();
    }
    async query(text, params) {
        if (!this.pool)
            throw new common_1.ServiceUnavailableException('db not ready');
        const client = await this.pool.connect();
        try {
            return await client.query(text, params);
        }
        finally {
            client.release();
        }
    }
};
exports.DbService = DbService;
exports.DbService = DbService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], DbService);
//# sourceMappingURL=db.service.js.map