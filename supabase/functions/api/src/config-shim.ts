// @nestjs/config stand-in: get('a.b') over the object server/src/config builds.
export class ConfigService {
  constructor(private readonly cfg: Record<string, unknown> = {}) {}
  get<T = unknown>(path: string): T | undefined {
    let v: unknown = this.cfg;
    for (const k of path.split('.')) v = (v as Record<string, unknown> | undefined)?.[k];
    return v as T | undefined;
  }
}
