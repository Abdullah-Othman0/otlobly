import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

// ponytail: throttle by verified user id, not IP — carrier NAT puts thousands
// of phones behind one address. Public routes have no user, so they fall to IP.
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, any>): Promise<string> {
    const user = req.user as { id?: string } | undefined;
    return Promise.resolve(user?.id ?? (req.ip as string) ?? 'unknown');
  }
}
