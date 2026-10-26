import crypto from 'node:crypto';
import { config } from '../config.js';

/**
 * Timing-safe string comparison to protect against timing side-channel attacks.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function timingSafeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }

  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');

  // Buffer lengths must match for timingSafeEqual
  if (bufA.length !== bufB.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Authentication middleware for protected CareerPilot Bridge routes.
 * Requires clients to provide the secret via the 'X-Bridge-Key' header.
 */
export function requireBridgeAuth(req, res, next) {
  const serverKey = config.BRIDGE_API_KEY;

  if (!serverKey) {
    // Server has not configured a bridge key, prevent any unauthenticated bypass
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'BRIDGE_API_KEY is not configured on the bridge server'
    });
  }

  const clientKey = req.headers['x-bridge-key'];

  if (!clientKey) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Missing required X-Bridge-Key header'
    });
  }

  if (!timingSafeCompare(clientKey, serverKey)) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid X-Bridge-Key header'
    });
  }

  next();
}
