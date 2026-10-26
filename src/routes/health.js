import { Router } from 'express';

const router = Router();

/**
 * GET /health
 * Returns server health status. Explicitly reveals NO secrets or internal URLs.
 */
router.get('/', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'careerpilot-bridge',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime())
  });
});

export default router;
