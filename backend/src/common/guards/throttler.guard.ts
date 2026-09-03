import { Injectable, ExecutionContext, Logger } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerException } from '@nestjs/throttler';
import * as jwt from 'jsonwebtoken';

@Injectable()
export class UserAwareThrottlerGuard extends ThrottlerGuard {
  private readonly guardLogger = new Logger(UserAwareThrottlerGuard.name);

  protected async getTracker(req: Record<string, any>): Promise<string> {
    // 1. If req.user is already populated by an upstream guard
    if (req.user && req.user.id) {
      return `user:${req.user.id}`;
    }

    // 2. Independently resolve user from Authorization Bearer token
    // This decouples rate-limiting tracker resolution from global guard execution order
    const authHeader = req.headers?.authorization || req.headers?.Authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7).trim();
      try {
        const decoded = jwt.decode(token) as { sub?: string } | null;
        if (decoded && decoded.sub) {
          return `user:${decoded.sub}`;
        }
      } catch {
        // Fall back to IP on decode failure
      }
    }

    // 3. Fallback to client IP for unauthenticated public endpoints
    const forwarded = req.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length > 0) {
      return forwarded.split(',')[0].trim();
    }
    return req.ips?.length ? req.ips[0] : req.ip;
  }

  protected async throwThrottlingException(
    context: ExecutionContext,
    throttlerLimitDetail?: any,
  ): Promise<void> {
    const req = context.switchToHttp().getRequest();
    const tracker = await this.getTracker(req);
    this.guardLogger.warn(
      JSON.stringify({
        rejectionReason: 'rate_limited',
        tracker,
        limit: throttlerLimitDetail.limit,
        ttl: throttlerLimitDetail.ttl,
      }),
    );
    throw new ThrottlerException();
  }
}
