import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { createRateLimiter } from '../src/middleware/rateLimiter.js';

// Setup test environment variables
config.BRIDGE_API_KEY = 'test-bridge-secret-key-12345';
config.N8N_JOB_INTAKE_KEY = 'test-n8n-intake-key-67890';
config.N8N_ORCHESTRATOR_KEY = 'test-n8n-orch-key-abcde';
config.ORCHESTRATOR_AUTH_HEADER = 'X-Custom-Orch-Auth';
config.ALLOWED_ORIGINS = ['http://localhost:5173', 'https://app.careerpilot.example'];
config.UPSTREAM_TIMEOUT_MS = 2000;

// Create test rate limiter (10 requests/minute)
const testRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 10
});

// Helper to start the Express app on an ephemeral port
async function startAppServer() {
  const app = createApp({ rateLimiter: testRateLimiter });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({
        server,
        url: `http://127.0.0.1:${port}`
      });
    });
  });
}

// Helper to create a mock upstream n8n HTTP server
function createMockN8nServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({
        server,
        url: `http://127.0.0.1:${port}`
      });
    });
  });
}

test('CareerPilot Secure Backend Bridge Test Suite', async (t) => {
  let appServer;
  let baseUrl;

  t.before(async () => {
    const started = await startAppServer();
    appServer = started.server;
    baseUrl = started.url;
  });

  t.after(async () => {
    await new Promise((resolve) => appServer.close(resolve));
  });

  // Reset rate limiter counts before each test
  t.beforeEach(() => {
    testRateLimiter.reset();
  });

  // --- 1. Health Route ---
  await t.test('GET /health returns 200 with service status and no secrets', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'careerpilot-bridge');
    assert.ok(typeof body.timestamp === 'string');
    assert.ok(typeof body.uptimeSeconds === 'number');

    // Ensure NO secrets leaked
    assert.equal(body.BRIDGE_API_KEY, undefined);
    assert.equal(body.N8N_JOB_INTAKE_KEY, undefined);
    assert.equal(body.N8N_BASE_URL, undefined);
  });

  // --- 2. Authentication Middleware ---
  await t.test('POST /api/job-intake without X-Bridge-Key returns 401', async () => {
    const res = await fetch(`${baseUrl}/api/job-intake`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobTitle: 'Engineer', jobDescription: 'Build systems' })
    });

    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.error, 'Unauthorized');
    assert.match(body.message, /Missing required X-Bridge-Key/);
  });

  await t.test('POST /api/job-intake with invalid X-Bridge-Key returns 401', async () => {
    const res = await fetch(`${baseUrl}/api/job-intake`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Key': 'wrong-key-value'
      },
      body: JSON.stringify({ jobTitle: 'Engineer', jobDescription: 'Build systems' })
    });

    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.error, 'Unauthorized');
    assert.match(body.message, /Invalid X-Bridge-Key/);
  });

  // --- 3. Input Validation ---
  await t.test('POST /api/job-intake with missing jobTitle or jobDescription returns 400', async () => {
    // Missing jobDescription
    const res1 = await fetch(`${baseUrl}/api/job-intake`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Key': config.BRIDGE_API_KEY
      },
      body: JSON.stringify({ jobTitle: 'Software Engineer' })
    });
    assert.equal(res1.status, 400);
    const body1 = await res1.json();
    assert.match(body1.message, /jobDescription/);

    // Missing jobTitle
    const res2 = await fetch(`${baseUrl}/api/job-intake`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Key': config.BRIDGE_API_KEY
      },
      body: JSON.stringify({ jobDescription: 'Looking for a senior engineer' })
    });
    assert.equal(res2.status, 400);
    const body2 = await res2.json();
    assert.match(body2.message, /jobTitle/);
  });

  await t.test('POST /api/orchestrator with invalid task returns 400', async () => {
    const res = await fetch(`${baseUrl}/api/orchestrator`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Key': config.BRIDGE_API_KEY
      },
      body: JSON.stringify({ task: 'unsupported_task', candidateProfile: {} })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /Allowed tasks/);
  });

  await t.test('POST /api/orchestrator with job_intake returns 400 directing to job-intake', async () => {
    const res = await fetch(`${baseUrl}/api/orchestrator`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Key': config.BRIDGE_API_KEY
      },
      body: JSON.stringify({ task: 'job_intake' })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.message, /Job intake must not be called through the orchestrator/);
  });

  // --- 4. Malformed JSON handling ---
  await t.test('Sending malformed JSON returns 400 without crashing', async () => {
    const res = await fetch(`${baseUrl}/api/job-intake`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Key': config.BRIDGE_API_KEY
      },
      body: '{ this is invalid json '
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error, 'Bad Request');
    assert.equal(body.message, 'Malformed JSON payload');
  });

  // --- 5. CORS Validation & Preflight ---
  await t.test('CORS blocks origins not in ALLOWED_ORIGINS (POST)', async () => {
    const res = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://malicious-site.example' }
    });
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.error, 'Forbidden');
  });

  await t.test('CORS blocks origins not in ALLOWED_ORIGINS (OPTIONS preflight)', async () => {
    const res = await fetch(`${baseUrl}/api/job-intake`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://unauthorized-domain.com' }
    });
    assert.equal(res.status, 403);
  });

  await t.test('CORS handles OPTIONS preflight for allowed origin (204)', async () => {
    const res = await fetch(`${baseUrl}/api/job-intake`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:5173' }
    });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.match(res.headers.get('access-control-allow-methods'), /GET, POST, OPTIONS/);
    assert.match(res.headers.get('access-control-allow-headers'), /X-Bridge-Key/);
    assert.match(res.headers.get('access-control-allow-headers'), /Authorization/);
    assert.notEqual(res.headers.get('access-control-allow-origin'), '*');
  });

  await t.test('CORS allows origins in ALLOWED_ORIGINS and sets proper headers on GET', async () => {
    const res = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'http://localhost:5173' }
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.notEqual(res.headers.get('access-control-allow-origin'), '*');
  });

  // --- 6. In-Memory Rate Limiting ---
  await t.test('Rate limiting enforces 10 req/min and returns 429 on the 11th request', async () => {
    testRateLimiter.reset();

    // Send 10 consecutive requests (valid or invalid body, before hitting limit)
    for (let i = 1; i <= 10; i++) {
      const res = await fetch(`${baseUrl}/api/job-intake`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bridge-Key': config.BRIDGE_API_KEY
        },
        body: JSON.stringify({ jobTitle: 'Test', jobDescription: 'Test' })
      });

      assert.notEqual(res.status, 429, `Request ${i} should not be rate limited`);
      assert.equal(res.headers.get('ratelimit-limit'), '10');
      assert.equal(res.headers.get('ratelimit-remaining'), String(10 - i));
    }

    // 11th request MUST be rejected with HTTP 429 Too Many Requests
    const resExceeded = await fetch(`${baseUrl}/api/job-intake`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Key': config.BRIDGE_API_KEY
      },
      body: JSON.stringify({ jobTitle: 'Test', jobDescription: 'Test' })
    });

    assert.equal(resExceeded.status, 429);
    const bodyExceeded = await resExceeded.json();
    assert.equal(bodyExceeded.error, 'Too Many Requests');
    assert.match(bodyExceeded.message, /Rate limit exceeded/);
    assert.ok(resExceeded.headers.get('retry-after'));
    assert.equal(resExceeded.headers.get('ratelimit-remaining'), '0');

    // Resetting rate limiter restores access
    testRateLimiter.reset();
    const resRecovered = await fetch(`${baseUrl}/api/job-intake`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Key': config.BRIDGE_API_KEY
      },
      body: JSON.stringify({ jobTitle: 'Test', jobDescription: 'Test' })
    });
    assert.notEqual(resRecovered.status, 429);
  });

  await t.test('Rate limiting also protects /api/orchestrator', async () => {
    testRateLimiter.reset();

    for (let i = 1; i <= 10; i++) {
      const res = await fetch(`${baseUrl}/api/orchestrator`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bridge-Key': config.BRIDGE_API_KEY
        },
        body: JSON.stringify({ task: 'job_discovery' })
      });
      assert.notEqual(res.status, 429);
    }

    const resBlocked = await fetch(`${baseUrl}/api/orchestrator`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Key': config.BRIDGE_API_KEY
      },
      body: JSON.stringify({ task: 'job_discovery' })
    });

    assert.equal(resBlocked.status, 429);
    const bodyBlocked = await resBlocked.json();
    assert.equal(bodyBlocked.error, 'Too Many Requests');
  });

  // --- 7. Successful Forwarding to Upstream n8n ---
  await t.test('POST /api/job-intake forwards to n8n webhook with X-CareerPilot-Key', async () => {
    let capturedHeaders = null;
    let capturedBody = null;
    let capturedPath = null;

    const mockN8n = await createMockN8nServer((req, res) => {
      capturedHeaders = req.headers;
      capturedPath = req.url;

      let raw = '';
      req.on('data', chunk => { raw += chunk; });
      req.on('end', () => {
        capturedBody = JSON.parse(raw);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          jobTitle: capturedBody.jobTitle,
          companyName: capturedBody.companyName || 'Unknown',
          requiredSkills: ['Node.js', 'System Architecture'],
          missingFields: []
        }));
      });
    });

    config.N8N_BASE_URL = mockN8n.url;

    try {
      const payload = {
        jobTitle: 'Senior Full Stack Engineer',
        jobDescription: 'Build scalable agentic microservices.',
        companyName: 'Acme Corp',
        location: 'Remote'
      };

      const res = await fetch(`${baseUrl}/api/job-intake`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bridge-Key': config.BRIDGE_API_KEY
        },
        body: JSON.stringify(payload)
      });

      assert.equal(res.status, 200);
      const resBody = await res.json();
      assert.equal(resBody.success, true);
      assert.equal(resBody.jobTitle, 'Senior Full Stack Engineer');
      assert.deepEqual(resBody.requiredSkills, ['Node.js', 'System Architecture']);

      // Verify what was delivered to n8n
      assert.equal(capturedPath, '/webhook/careerpilot-job-intake');
      assert.equal(capturedHeaders['x-careerpilot-key'], config.N8N_JOB_INTAKE_KEY);
      assert.equal(capturedBody.companyName, 'Acme Corp');
    } finally {
      await new Promise(r => mockN8n.server.close(r));
    }
  });

  await t.test('POST /api/orchestrator forwards with ORCHESTRATOR_AUTH_HEADER and task schema', async () => {
    let capturedHeaders = null;
    let capturedBody = null;
    let capturedPath = null;

    const mockN8n = await createMockN8nServer((req, res) => {
      capturedHeaders = req.headers;
      capturedPath = req.url;

      let raw = '';
      req.on('data', chunk => { raw += chunk; });
      req.on('end', () => {
        capturedBody = JSON.parse(raw);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          task: capturedBody.task,
          result: { report: 'Company research completed' }
        }));
      });
    });

    config.N8N_BASE_URL = mockN8n.url;

    try {
      const payload = {
        task: 'company_research',
        companyName: 'TechCorp',
        candidateProfile: { skills: ['Node.js', 'Python'] }
      };

      const res = await fetch(`${baseUrl}/api/orchestrator`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bridge-Key': config.BRIDGE_API_KEY
        },
        body: JSON.stringify(payload)
      });

      assert.equal(res.status, 200);
      const resBody = await res.json();
      assert.equal(resBody.success, true);
      assert.equal(resBody.task, 'company_research');

      // Verify custom auth header was forwarded to orchestrator
      assert.equal(capturedPath, '/webhook/careerpilot-orchestrator');
      assert.equal(capturedHeaders[config.ORCHESTRATOR_AUTH_HEADER.toLowerCase()], config.N8N_ORCHESTRATOR_KEY);
      assert.equal(capturedBody.companyName, 'TechCorp');
    } finally {
      await new Promise(r => mockN8n.server.close(r));
    }
  });

  // --- 8. Upstream Failure & Timeout Handling ---
  await t.test('Upstream 500 from n8n returns 502 Bad Gateway without crashing', async () => {
    const mockN8n = await createMockN8nServer((req, res) => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Internal workflow node crashed' }));
    });

    config.N8N_BASE_URL = mockN8n.url;

    try {
      const res = await fetch(`${baseUrl}/api/orchestrator`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bridge-Key': config.BRIDGE_API_KEY
        },
        body: JSON.stringify({ task: 'job_discovery' })
      });

      assert.equal(res.status, 502);
      const resBody = await res.json();
      assert.equal(resBody.error, 'UpstreamError');
      assert.match(resBody.message, /Upstream error \(500\)/);
    } finally {
      await new Promise(r => mockN8n.server.close(r));
    }
  });

  await t.test('Unreachable n8n returns 502 Bad Gateway', async () => {
    // Non-existent port
    config.N8N_BASE_URL = 'http://127.0.0.1:59999';

    const res = await fetch(`${baseUrl}/api/job-intake`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Key': config.BRIDGE_API_KEY
      },
      body: JSON.stringify({ jobTitle: 'Engineer', jobDescription: 'Write code' })
    });

    assert.equal(res.status, 502);
    const resBody = await res.json();
    assert.equal(resBody.error, 'UpstreamError');
    assert.match(resBody.message, /Unable to connect/);
  });

  await t.test('Slow n8n exceeding timeout returns 504 Gateway Timeout', async () => {
    // Create slow upstream that sleeps longer than timeout
    const originalTimeout = config.UPSTREAM_TIMEOUT_MS;
    config.UPSTREAM_TIMEOUT_MS = 150; // set short timeout for test

    const slowMock = await createMockN8nServer((req, res) => {
      setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      }, 400);
    });

    config.N8N_BASE_URL = slowMock.url;

    try {
      const res = await fetch(`${baseUrl}/api/job-intake`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bridge-Key': config.BRIDGE_API_KEY
        },
        body: JSON.stringify({ jobTitle: 'Engineer', jobDescription: 'Write code' })
      });

      assert.equal(res.status, 504);
      const resBody = await res.json();
      assert.equal(resBody.error, 'UpstreamError');
      assert.match(resBody.message, /Gateway Timeout/);
    } finally {
      config.UPSTREAM_TIMEOUT_MS = originalTimeout;
      await new Promise(r => slowMock.server.close(r));
    }
  });
});
