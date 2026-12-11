// Stand-ins for the @nestjs/common symbols the server's services import, so the
// same files run in the Edge Function. No DI here: main.ts wires by hand.
// ponytail: only what server/src/{db,modules}/** actually uses; add on demand.

export const Injectable = () => (_target: unknown, _ctx?: unknown) => {};
export const Global = Injectable;
export const Module = (_meta: unknown) => Injectable();
export const SetMetadata = (_k: string, _v: unknown) => Injectable();

export class Logger {
  constructor(private readonly ctx = '') {}
  log(m: unknown) { console.log(`[${this.ctx}]`, m); }
  warn(m: unknown) { console.warn(`[${this.ctx}]`, m); }
  error(m: unknown, stack?: unknown) { console.error(`[${this.ctx}]`, m, stack ?? ''); }
}

export class HttpException extends Error {
  constructor(message: string, private readonly status: number) {
    super(message);
  }
  getStatus() { return this.status; }
}
export class NotFoundException extends HttpException {
  constructor(m = 'Not Found') { super(m, 404); }
}
export class UnauthorizedException extends HttpException {
  constructor(m = 'Unauthorized') { super(m, 401); }
}
export class BadRequestException extends HttpException {
  constructor(m = 'Bad Request') { super(m, 400); }
}
export class ServiceUnavailableException extends HttpException {
  constructor(m = 'Service Unavailable') { super(m, 503); }
}
