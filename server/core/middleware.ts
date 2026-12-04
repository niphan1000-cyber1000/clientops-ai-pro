import type express from 'express';

export function getTrustedClientIp(req: express.Request): string {
  const hops = Number(process.env.TRUSTED_PROXY_HOPS || 0);
  if (hops > 0 && req.ip) {
    return req.ip;
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: { windowMs: number; maxRequests: number }) {
  const buckets = new Map<string, RateBucket>();

  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const key = `${getTrustedClientIp(req)}:${req.baseUrl}`;
    const now = Date.now();
    const current = buckets.get(key);

    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (current.count >= options.maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please slow down and retry shortly.',
      });
      return;
    }

    current.count += 1;
    next();
  };
}

export function sanitizeProviderError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return {
      status: 503,
      message: 'AI Operations Assistant is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 502,
      message: 'AI provider rejected credentials. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'AI Operations quota temporarily exhausted. Please retry shortly.',
    };
  }
  return {
    status: 502,
    message: 'AI Operations Assistant encountered an upstream error. Details were logged on the server.',
  };
}
