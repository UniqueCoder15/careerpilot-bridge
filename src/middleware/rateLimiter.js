/**
 * In-memory rate limiter middleware.
 * Enforces a strict limit of requests per client IP within a sliding/fixed time window.
 * Returns HTTP 429 Too Many Requests when the limit is exceeded.
 */
export function createRateLimiter(options = {}) {
  const windowMs = options.windowMs || 60 * 1000; // 1 minute default
  const max = options.max || 10; // 10 requests per window
  const message = options.message || 'Rate limit exceeded: maximum 10 requests per minute allowed.';

  // Map of client IP -> { count: number, resetTime: number }
  const clients = new Map();

  // Periodic cleanup of stale client records every minute
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [ip, data] of clients.entries()) {
      if (now > data.resetTime) {
        clients.delete(ip);
      }
    }
  }, windowMs);

  // Unref the timer so it doesn't prevent Node process exit
  if (cleanupTimer.unref) {
    cleanupTimer.unref();
  }

  const rateLimiter = function (req, res, next) {
    // Determine client identifier (supports proxy headers if trust proxy is enabled)
    const clientIp = req.ip ||
      req.headers['x-forwarded-for']?.split(',')[0].trim() ||
      req.socket?.remoteAddress ||
      'unknown-client';

    const now = Date.now();
    let record = clients.get(clientIp);

    if (!record || now > record.resetTime) {
      record = { count: 1, resetTime: now + windowMs };
      clients.set(clientIp, record);
    } else {
      record.count += 1;
    }

    const remaining = Math.max(0, max - record.count);
    const resetSeconds = Math.max(1, Math.ceil((record.resetTime - now) / 1000));

    // Standard RateLimit headers
    res.setHeader('RateLimit-Limit', max);
    res.setHeader('RateLimit-Remaining', remaining);
    res.setHeader('RateLimit-Reset', resetSeconds);

    if (record.count > max) {
      res.setHeader('Retry-After', resetSeconds);
      return res.status(429).json({
        error: 'Too Many Requests',
        message
      });
    }

    next();
  };

  // Utility to clear rate limit state (useful in automated tests)
  rateLimiter.reset = () => {
    clients.clear();
  };

  return rateLimiter;
}
