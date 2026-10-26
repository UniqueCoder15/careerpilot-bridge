import express from 'express';
import { safeLogger } from './middleware/logger.js';
import { corsMiddleware } from './middleware/cors.js';
import { requireBridgeAuth } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

import healthRouter from './routes/health.js';
import jobIntakeRouter from './routes/jobIntake.js';
import orchestratorRouter from './routes/orchestrator.js';

export function createApp() {
  const app = express();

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

  // Strict CORS policy
  app.use(corsMiddleware);

  // Request body parsing with a 1MB limit to protect against payload flooding
  app.use(express.json({ limit: '1mb' }));

  // Public health check route (used by Render, ping monitors, and uptime probes)
  app.use('/health', healthRouter);

  // Protected API routes requiring X-Bridge-Key
  app.use('/api/job-intake', requireBridgeAuth, jobIntakeRouter);
  app.use('/api/orchestrator', requireBridgeAuth, orchestratorRouter);

  // 404 handler for undefined routes
  app.use(notFoundHandler);

  // Central error handler
  app.use(errorHandler);

  return app;
}
