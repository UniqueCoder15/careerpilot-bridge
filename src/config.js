import dotenv from 'dotenv';

// Load environment variables from .env file if present
dotenv.config();

/**
 * Normalizes a base URL by trimming whitespace and removing trailing slashes.
 * @param {string} url
 * @returns {string}
 */
function normalizeUrl(url) {
  if (!url) return '';
  return url.trim().replace(/\/+$/, '');
}

/**
 * Parses a comma-separated list of allowed origins.
 * @param {string} originsStr
 * @returns {string[]}
 */
function parseAllowedOrigins(originsStr) {
  if (!originsStr || typeof originsStr !== 'string') return [];
  return originsStr
    .split(',')
    .map(origin => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export const config = {
  // Server port
  PORT: parseInt(process.env.PORT, 10) || 3000,

  // Upstream n8n configuration
  N8N_BASE_URL: normalizeUrl(process.env.N8N_BASE_URL || ''),
  N8N_JOB_INTAKE_KEY: process.env.N8N_JOB_INTAKE_KEY || '',
  N8N_ORCHESTRATOR_KEY: process.env.N8N_ORCHESTRATOR_KEY || '',
  ORCHESTRATOR_AUTH_HEADER: process.env.ORCHESTRATOR_AUTH_HEADER || 'X-CareerPilot-Key',

  // Bridge client authentication secret
  BRIDGE_API_KEY: process.env.BRIDGE_API_KEY || '',

  // Allowed CORS origins
  ALLOWED_ORIGINS: parseAllowedOrigins(process.env.ALLOWED_ORIGINS || ''),

  // Upstream timeout in milliseconds (default 60 seconds)
  UPSTREAM_TIMEOUT_MS: parseInt(process.env.UPSTREAM_TIMEOUT_MS, 10) || 60000,

  // Environment mode
  NODE_ENV: process.env.NODE_ENV || 'development'
};

/**
 * Validates that essential configuration is set for forwarding.
 * Does not throw on server startup so /health can report status,
 * but provides route-level checks before making upstream calls.
 */
export function validateUpstreamConfig(service = 'job-intake') {
  const missing = [];
  if (!config.N8N_BASE_URL) missing.push('N8N_BASE_URL');

  if (service === 'job-intake' && !config.N8N_JOB_INTAKE_KEY) {
    missing.push('N8N_JOB_INTAKE_KEY');
  }

  if (service === 'orchestrator' && !config.N8N_ORCHESTRATOR_KEY) {
    missing.push('N8N_ORCHESTRATOR_KEY');
  }

  return {
    valid: missing.length === 0,
    missing
  };
}
