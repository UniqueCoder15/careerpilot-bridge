import { config } from '../config.js';

/**
 * Custom error class for upstream n8n communication failures.
 */
export class UpstreamError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.name = 'UpstreamError';
    this.status = status;
    this.details = details;
  }
}

/**
 * Sends a validated POST request to an n8n webhook.
 *
 * @param {string} endpointPath - e.g. '/webhook/careerpilot-job-intake'
 * @param {object} payload - The JSON payload to forward
 * @param {Record<string, string>} authHeaders - Header name & secret key
 * @returns {Promise<any>} Upstream response payload
 */
export async function forwardToN8n(endpointPath, payload, authHeaders) {
  const targetUrl = `${config.N8N_BASE_URL}${endpointPath}`;

  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'CareerPilot-Bridge/1.0',
    ...authHeaders
  };

  let response;
  try {
    response = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(config.UPSTREAM_TIMEOUT_MS)
    });
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      throw new UpstreamError(
        504,
        'Gateway Timeout: Upstream n8n workflow exceeded execution timeout.'
      );
    }

    // Network errors (e.g., connection refused, DNS failure, tunnel offline)
    throw new UpstreamError(
      502,
      'Bad Gateway: Unable to connect to upstream n8n workflow. Ensure n8n and the tunnel are running.'
    );
  }

  // Handle non-2xx responses from n8n
  if (!response.ok) {
    let errorDetails = null;
    try {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const body = await response.json();
        // Extract safe message if provided, without echoing credentials
        if (body && typeof body.message === 'string') {
          errorDetails = body.message;
        }
      }
    } catch {
      // Ignore response body parse failure
    }

    const message = errorDetails
      ? `Upstream error (${response.status}): ${errorDetails}`
      : `Upstream n8n workflow returned HTTP status ${response.status}.`;

    throw new UpstreamError(502, message);
  }

  // Handle successful upstream response
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return await response.json();
  }

  const text = await response.text();
  return {
    success: true,
    message: text || 'Workflow completed successfully'
  };
}
