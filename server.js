import { createApp } from './src/app.js';
import { config } from './src/config.js';

const app = createApp();

const server = app.listen(config.PORT, () => {
  console.log(`[CareerPilot Bridge] Server running on port ${config.PORT}`);
  console.log(`[CareerPilot Bridge] Environment: ${config.NODE_ENV}`);
  console.log(`[CareerPilot Bridge] Allowed CORS origins: ${config.ALLOWED_ORIGINS.length > 0 ? config.ALLOWED_ORIGINS.join(', ') : 'None configured (Non-browser only)'}`);
  console.log(`[CareerPilot Bridge] Orchestrator auth header: ${config.ORCHESTRATOR_AUTH_HEADER}`);
  console.log(`[CareerPilot Bridge] Upstream timeout: ${config.UPSTREAM_TIMEOUT_MS}ms`);
});

// Graceful shutdown handling
function handleShutdown(signal) {
  console.log(`[CareerPilot Bridge] Received ${signal}. Closing HTTP server...`);
  server.close(() => {
    console.log('[CareerPilot Bridge] HTTP server closed gracefully.');
    process.exit(0);
  });

  // Force close after 10 seconds if lingering connections exist
  setTimeout(() => {
    console.error('[CareerPilot Bridge] Forced shutdown after timeout.');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));
