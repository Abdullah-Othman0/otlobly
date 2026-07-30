import { OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryResult, QueryResultRow } from 'pg';
export declare class DbService implements OnModuleInit, OnModuleDestroy {
    private readonly config;
    private pool;
    constructor(config: ConfigService);
    onModuleInit(): void;
    onModuleDestroy(): Promise<void>;
    query<R extends QueryResultRow = QueryResultRow>(text: string, params: unknown[]): Promise<QueryResult<R>>;
}
