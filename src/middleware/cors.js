import { config } from '../config.js';

/**
 * CORS middleware enforcing strict origin validation based on ALLOWED_ORIGINS.
 * Wildcard '*' is strictly prohibited for security.
 * NOTE: CORS restricts browser cross-origin requests; it does NOT authenticate callers.
 * All protected endpoints still require explicit X-Bridge-Key authentication.
 */
export function corsMiddleware(req, res, next) {
  const origin = req.headers.origin;

  // Requests without an Origin header (such as curl, postman, or server-to-server)
  if (!origin) {
    return next();
  }

  const normalizedOrigin = origin.replace(/\/+$/, '');
  const allowed = config.ALLOWED_ORIGINS.includes(normalizedOrigin);

  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Bridge-Key, Authorization');
    res.setHeader('Access-Control-Max-Age', '86400'); // 24 hours preflight cache
    res.setHeader('Vary', 'Origin');

    // Handle preflight request
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    return next();
  }

  // Origin is not allowed
  if (req.method === 'OPTIONS') {
    return res.status(403).json({
      error: 'Forbidden',
      message: 'CORS origin not allowed'
    });
  }

  // For non-OPTIONS requests from disallowed origins, continue without CORS headers
  // or return 403. Returning 403 is more explicit.
  return res.status(403).json({
    error: 'Forbidden',
    message: 'Origin not allowed by CORS policy'
  });
}
