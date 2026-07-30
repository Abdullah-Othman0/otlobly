import {
  Injectable,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

@Injectable()
export class DbService implements OnModuleDestroy {
  private pool: Pool | null = null;

  constructor(private readonly config: ConfigService) {}

  // ponytail: pool built on first query, not at boot — a missing DATABASE_URL
  // must not take /health down with it (Render probes it before env is right)
  private getPool(): Pool {
    if (this.pool) return this.pool;
    const url = this.config.get<string>('supabase.databaseUrl') ?? '';
    if (!url) throw new ServiceUnavailableException('DATABASE_URL missing');
    this.pool = new Pool({
      connectionString: url,
      max: 5,
      idleTimeoutMillis: 30_000,
    });
    return this.pool;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) await this.pool.end();
  }

  async query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[],
  ): Promise<QueryResult<R>> {
    const client: PoolClient = await this.getPool().connect();
    try {
      return await client.query<R>(text, params);
    } finally {
      client.release();
    }
  }
}
