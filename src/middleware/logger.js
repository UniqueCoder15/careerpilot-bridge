/**
 * Safe HTTP request logger.
 * Explicitly avoids logging secrets, auth headers, candidate profiles, or request bodies.
 */
export function safeLogger(req, res, next) {
  const start = Date.now();
  const { method, path } = req;

  res.on('finish', () => {
    const duration = Date.now() - start;
    const status = res.statusCode;
    const timestamp = new Date().toISOString();
    // Only log metadata: timestamp, method, path, status, duration
    console.log(`[${timestamp}] ${method} ${path} ${status} - ${duration}ms`);
  });

  next();
}
