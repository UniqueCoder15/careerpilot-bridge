import { Router } from 'express';
import { config, validateUpstreamConfig } from '../config.js';
import { forwardToN8n, UpstreamError } from '../services/n8nClient.js';

const router = Router();

const ALLOWED_TASKS = [
  'job_discovery',
  'job_intelligence',
  'company_research',
  'application_copilot'
];

/**
 * POST /api/orchestrator
 * Validates the requested task and forwards it to the authenticated n8n Main Orchestrator webhook.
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

    const { task } = body;

    if (!task || typeof task !== 'string' || !task.trim()) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Missing required field: task'
      });
    }

    const normalizedTask = task.trim();

    // Prevent calling job intake via orchestrator
    if (normalizedTask === 'job_intake' || normalizedTask.includes('intake')) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Job intake must not be called through the orchestrator. Use /api/job-intake instead.'
      });
    }

    // Validate that the task is one of the supported specialist agent tasks
    if (!ALLOWED_TASKS.includes(normalizedTask)) {
      return res.status(400).json({
        error: 'Bad Request',
        message: `Invalid task '${normalizedTask}'. Allowed tasks: ${ALLOWED_TASKS.join(', ')}`
      });
    }

    // Check upstream configuration
    const check = validateUpstreamConfig('orchestrator');
    if (!check.valid) {
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Upstream orchestrator service is not configured on bridge server'
      });
    }

    // Forward to n8n Main Orchestrator Webhook
    // Preserve entire request schema including task, candidateProfile, and task-specific parameters
    const authHeaders = {
      [config.ORCHESTRATOR_AUTH_HEADER]: config.N8N_ORCHESTRATOR_KEY
    };

    const responseData = await forwardToN8n(
      '/webhook/careerpilot-orchestrator',
      body,
      authHeaders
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
