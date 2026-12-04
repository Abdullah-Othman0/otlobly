import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  private readonly lastAlert = new Map<string, number>();

  /** Called for unexpected 500s, e.g. to page the ops chat. */
  constructor(private readonly onServerError?: (message: string) => void) {}

  // Only route + error class leave the server: pg messages can carry user ids
  // and SQL. One alert per route per minute so a crash loop can't flood ops.
  private alert(req: { method?: string; path?: string }, e: unknown): void {
    if (!this.onServerError) return;
    // The path can carry ids; keep the shape, drop the values.
    const path = (req.path ?? '').replace(/[0-9a-f-]{36}/gi, ':id');
    const key = `${req.method ?? ''} ${path}`;
    const now = Date.now();
    if (now - (this.lastAlert.get(key) ?? 0) < 60_000) return;
    this.lastAlert.set(key, now);
    const kind = e instanceof Error ? e.constructor.name : typeof e;
    this.onServerError(`🔥 500 on ${key} (${kind}) — see server logs`);
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status: number;
    let message: string | object;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      message = typeof res === 'string' ? { message: res } : res;
    } else {
      status = 500;
      message = { message: 'Internal server error' };
      this.logger.error(
        `Unhandled exception: ${exception instanceof Error ? exception.message : String(exception)}`,
        exception instanceof Error ? exception.stack : undefined,
      );
      this.alert(
        ctx.getRequest<{ method?: string; path?: string }>(),
        exception,
      );
    }

    response.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      ...(typeof message === 'object' ? message : { message }),
    });
  }
}
