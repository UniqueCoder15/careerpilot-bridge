import express from 'express';
import { safeLogger } from './middleware/logger.js';
import { corsMiddleware } from './middleware/cors.js';
import { requireBridgeAuth } from './middleware/auth.js';
import { createRateLimiter } from './middleware/rateLimiter.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

import healthRouter from './routes/health.js';
import jobIntakeRouter from './routes/jobIntake.js';
import orchestratorRouter from './routes/orchestrator.js';

export function createApp(options = {}) {
  const app = express();

  // Trust first proxy hop (e.g. Render, Cloudflare tunnels) for accurate client IP
  app.set('trust proxy', 1);

  // Basic security hardening headers
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Safe request logger (never logs headers, bodies, or candidate data)
  app.use(safeLogger);

  // Strict CORS policy based on ALLOWED_ORIGINS
  app.use(corsMiddleware);

  // Request body parsing with a 1MB limit to protect against payload flooding
  app.use(express.json({ limit: '1mb' }));

  // In-memory rate limiting: 10 requests per minute per client IP for protected API endpoints
  const apiRateLimiter = options.rateLimiter || createRateLimiter({
    windowMs: 60 * 1000,
    max: 10
  });

  // Public health check route (used by Render, ping monitors, and uptime probes)
  app.use('/health', healthRouter);

  // Protected API routes requiring rate limiting and X-Bridge-Key
  app.use('/api/job-intake', apiRateLimiter, requireBridgeAuth, jobIntakeRouter);
  app.use('/api/orchestrator', apiRateLimiter, requireBridgeAuth, orchestratorRouter);

  // 404 handler for undefined routes
  app.use(notFoundHandler);

  // Central error handler
  app.use(errorHandler);

  return app;
}
