import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

@Injectable()
export class DbService implements OnModuleInit, OnModuleDestroy {
  private pool: Pool | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const url = this.config.get<string>('supabase.databaseUrl') ?? '';
    if (!url) throw new ServiceUnavailableException('DATABASE_URL missing');
    this.pool = new Pool({
      connectionString: url,
      max: 5,
      idleTimeoutMillis: 30_000,
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) await this.pool.end();
  }

  async query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[],
  ): Promise<QueryResult<R>> {
    if (!this.pool) throw new ServiceUnavailableException('db not ready');
    const client: PoolClient = await this.pool.connect();
    try {
      return await client.query<R>(text, params);
    } finally {
      client.release();
    }
  }
}
