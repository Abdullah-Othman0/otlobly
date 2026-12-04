// server/src/db imports 'pg'; in Deno that is the npm package.
import pg from 'npm:pg@8.13.1';
export const Pool = pg.Pool;
export type { PoolClient, QueryResult, QueryResultRow } from 'npm:pg@8.13.1';
