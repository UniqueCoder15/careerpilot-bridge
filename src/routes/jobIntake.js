import { Router } from 'express';
import { config, validateUpstreamConfig } from '../config.js';
import { forwardToN8n, UpstreamError } from '../services/n8nClient.js';

const router = Router();

/**
 * POST /api/job-intake
 * Validates incoming job data and forwards it to the authenticated n8n Job Intake webhook.
 */
router.post('/', async (req, res, next) => {
  try {
    const body = req.body;

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Request body must be a valid JSON object'
      });
    }

    const { jobTitle, jobDescription } = body;

    // Validate required fields
    if (typeof jobTitle !== 'string' || !jobTitle.trim()) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Missing or empty required field: jobTitle'
      });
    }

    if (typeof jobDescription !== 'string' || !jobDescription.trim()) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Missing or empty required field: jobDescription'
      });
    }

    // Check upstream configuration
    const check = validateUpstreamConfig('job-intake');
    if (!check.valid) {
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Upstream job-intake service is not configured on bridge server'
      });
    }

    // Forward to n8n Job Intake Webhook
    // Preserve all incoming fields (e.g. companyName, jobUrl, location, etc.)
    const responseData = await forwardToN8n(
      '/webhook/careerpilot-job-intake',
      body,
      {
        'X-CareerPilot-Key': config.N8N_JOB_INTAKE_KEY
      }
    );

    return res.status(200).json(responseData);
  } catch (err) {
    if (err instanceof UpstreamError) {
      return res.status(err.status).json({
        error: err.name,
        message: err.message
      });
    }
    next(err);
  }
});

export default router;
