# CareerPilot Secure Backend Bridge — ₹0 MVP

A lightweight, production-conscious Node.js backend bridge for the **CareerPilot** multi-agent application.

This bridge acts as a secure reverse proxy and mediation layer between clients and your authenticated n8n agent workflows. It ensures that internal n8n webhook secrets (`N8N_JOB_INTAKE_KEY` and `N8N_ORCHESTRATOR_KEY`) and tunnel URLs never touch client-side browser code.

---

## Architecture Overview

```
                      ┌────────────────────────────────────────┐
                      │        CareerPilot Bridge (Node)       │
                      │  Port: 3000 / Render Free Web Service  │
                      └──────────────────┬─────────────────────┘
                                         │
                   ┌─────────────────────┴─────────────────────┐
                   │                                           │
       POST /api/job-intake                       POST /api/orchestrator
       (Auth: X-Bridge-Key)                        (Auth: X-Bridge-Key)
                   │                                           │
                   ▼                                           ▼
         Native fetch + Timeout                      Native fetch + Timeout
     Header: X-CareerPilot-Key               Header: [ORCHESTRATOR_AUTH_HEADER]
                   │                                           │
                   ▼                                           ▼
   ┌───────────────────────────────┐           ┌───────────────────────────────┐
   │ n8n Webhook: Job Intake       │           │ n8n Webhook: Orchestrator     │
   │ /webhook/careerpilot-job-intake│          │ /webhook/careerpilot-orchestrator
   │                               │           │                               │
   │ • Extracts jobTitle/jobDesc   │           │ Tasks handled:                │
   │ • Analyzes requirements/skills│           │ • job_discovery               │
   │ • Returns structured payload  │           │ • job_intelligence            │
   └───────────────────────────────┘           │ • company_research            │
                                               │ • application_copilot         │
                                               └───────────────────────────────┘
```

---

## 1. Local Setup on macOS

### Prerequisites
- **Node.js**: v20.0.0 or later (Tested on Node v24).
- **npm**: v10.0.0 or later.
- Your local n8n instance and Cloudflare Quick Tunnel (or local network port) running.

### Installation
Clone or navigate to this folder on your Mac:
```bash
cd /Users/vaibhavythecoder/Desktop/careerpilot-bridge
npm install
```

---

## 2. Configuring Secrets in a Local `.env`

Copy `.env.example` to create your local `.env`:
```bash
cp .env.example .env
```

### Generating Strong Secrets Locally
Never invent weak passwords or reuse keys. Generate strong 256-bit (64-character hex) random secrets locally using either of these commands in your Mac terminal:

```bash
# Using Node.js crypto:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# OR using OpenSSL:
openssl rand -hex 32
```

### Environment Variables Reference

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `PORT` | Local port for the Express server | `3000` |
| `N8N_BASE_URL` | Base URL of n8n instance / Cloudflare Quick Tunnel (no trailing slash) | `https://random-subdomain.trycloudflare.com` |
| `N8N_JOB_INTAKE_KEY` | Secret key for Job Intake n8n webhook | Secret token configured in n8n |
| `N8N_ORCHESTRATOR_KEY` | Secret key for Main Orchestrator n8n webhook | Secret token configured in n8n |
| `ORCHESTRATOR_AUTH_HEADER` | Header name expected by n8n for Orchestrator | `X-CareerPilot-Key` |
| `BRIDGE_API_KEY` | Secret required by clients calling this bridge | Your generated 64-char hex secret |
| `ALLOWED_ORIGINS` | Comma-separated list of allowed browser origins | `http://localhost:5173,https://my-frontend.base44.app` |
| `UPSTREAM_TIMEOUT_MS` | Max time in ms before aborting slow n8n workflows | `60000` (60s) |

> **Security Rule**: Never commit `.env` or paste actual API secrets into chat or public repositories. `.gitignore` is already configured to exclude `.env` files.

---

## 3. Running and Testing Locally

### Start the Server
```bash
# Start in standard production mode
npm start

# OR start in development mode with automatic restart on file change
npm run dev
```

### Run Automated Tests
A comprehensive test suite using Node's built-in native test runner (`node:test`) is included (₹0 budget, no extra external testing dependencies):
```bash
npm test
```

### Manual Testing with `curl`

#### 1. Test Health Check (`GET /health`)
Does not require authentication.
```bash
curl -i http://localhost:3000/health
```
Expected response (HTTP 200):
```json
{
  "status": "ok",
  "service": "careerpilot-bridge",
  "timestamp": "2026-10-26T16:55:23.472Z",
  "uptimeSeconds": 14
}
```

#### 2. Test Authentication Failure
Omit `X-Bridge-Key`:
```bash
curl -i -X POST http://localhost:3000/api/job-intake \
  -H "Content-Type: application/json" \
  -d '{"jobTitle":"Software Engineer","jobDescription":"Build scalable backends"}'
```
Expected response: **HTTP 401 Unauthorized** with `{"error":"Unauthorized","message":"Missing required X-Bridge-Key header"}`.

#### 3. Test Job Intake (`POST /api/job-intake`)
Requires `X-Bridge-Key`, `jobTitle`, and `jobDescription`:
```bash
curl -i -X POST http://localhost:3000/api/job-intake \
  -H "Content-Type: application/json" \
  -H "X-Bridge-Key: YOUR_BRIDGE_API_KEY" \
  -d '{
    "jobTitle": "Lead AI Engineer",
    "jobDescription": "We are looking for an experienced AI engineer skilled in Node.js, multi-agent frameworks, and vector search.",
    "companyName": "Acme Innovations",
    "location": "Remote",
    "jobUrl": "https://example.com/jobs/123"
  }'
```
Expected response: **HTTP 200** with the structured analysis from n8n (`jobTitle`, `companyName`, `requiredSkills`, `salary`, `jobSummary`, `missingFields`).

#### 4. Test Orchestrator (`POST /api/orchestrator`)
Requires `X-Bridge-Key` and a valid `task` (`job_discovery`, `job_intelligence`, `company_research`, or `application_copilot`):
```bash
curl -i -X POST http://localhost:3000/api/orchestrator \
  -H "Content-Type: application/json" \
  -H "X-Bridge-Key: YOUR_BRIDGE_API_KEY" \
  -d '{
    "task": "company_research",
    "companyName": "Stripe",
    "candidateProfile": {
      "targetRole": "Backend Engineer",
      "yearsExperience": 5
    }
  }'
```
Expected response: **HTTP 200** with specialist agent findings forwarded from the Main Orchestrator.

> **Note**: If you send `task: "job_intake"` to `/api/orchestrator`, it will return **HTTP 400 Bad Request**, directing you to call `/api/job-intake` directly.

---

## 4. Pushing to GitHub

To push this codebase to your GitHub account:

```bash
cd /Users/vaibhavythecoder/Desktop/careerpilot-bridge

# 1. Initialize git (if not already initialized)
git init

# 2. Stage files (verify with git status that .env is NOT staged!)
git status
git add .

# 3. Create initial commit
git commit -m "feat: Initial commit for CareerPilot Secure Backend Bridge"

# 4. Link your remote GitHub repository
git branch -M main
git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/careerpilot-bridge.git

# 5. Push code
git push -u origin main
```

---

## 5. Deploying to Render Free Web Service (₹0 Budget)

Render provides a free web service tier suitable for hobby/testing projects.

1. **Sign in to Render**: Go to [render.com](https://render.com) and sign in.
2. **Create New Web Service**:
   - Click **New +** -> **Web Service**.
   - Select **Build and deploy from a Git repository**.
   - Connect your GitHub account and choose `careerpilot-bridge`.
3. **Configure Settings**:
   - **Name**: `careerpilot-bridge` (or similar)
   - **Region**: Choose the closest region (e.g., Singapore or Frankfurt)
   - **Branch**: `main`
   - **Root Directory**: Leave blank (root of repository)
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: Select **Free**
4. **Configure Environment Variables**:
   In the **Environment Variables** section on Render, add each variable one-by-one:
   - `PORT`: (Render sets this automatically, but you can leave it to Render's default)
   - `N8N_BASE_URL`: `https://your-tunnel.trycloudflare.com` (or your permanent n8n domain)
   - `N8N_JOB_INTAKE_KEY`: your secret n8n job intake key
   - `N8N_ORCHESTRATOR_KEY`: your secret n8n orchestrator key
   - `ORCHESTRATOR_AUTH_HEADER`: `X-CareerPilot-Key` (or your custom header name)
   - `BRIDGE_API_KEY`: your generated 64-char hex secret
   - `ALLOWED_ORIGINS`: your frontend URLs, e.g., `https://my-app.base44.app`
   - `UPSTREAM_TIMEOUT_MS`: `60000`
5. **Deploy**:
   - Click **Create Web Service**.
   - Render will build and deploy your app. Once deployed, you will get a URL like `https://careerpilot-bridge-xxxx.onrender.com`.
   - Verify health check at `https://careerpilot-bridge-xxxx.onrender.com/health`.

---

## 6. Important Operational Notes & Limitations

### A. Updating `N8N_BASE_URL` When Cloudflare Quick Tunnel Restarts
Cloudflare Quick Tunnels (`cloudflared tunnel --url http://localhost:5678`) assign a dynamic hostname (e.g., `https://example-random-words.trycloudflare.com`) that changes whenever the tunnel process is restarted.
- **When testing locally**: Update `N8N_BASE_URL` in your local `.env` and restart the bridge (`npm run dev`).
- **When deployed on Render**:
  1. Open your Render Dashboard -> select `careerpilot-bridge`.
  2. Navigate to **Environment**.
  3. Edit `N8N_BASE_URL` with your new Quick Tunnel URL.
  4. Click **Save Changes**. Render will automatically trigger a zero-downtime redeploy with the updated URL.
- **Production Recommendation**: Cloudflare Quick Tunnels are temporary and intended for testing/development. For a permanent ₹0 production setup, configure a named Cloudflare Tunnel with a free custom domain or deploy n8n to a host with a persistent domain and SSL certificate.

### B. Local n8n Must Be Active
The bridge is a secure routing proxy; it does not host or execute the AI workflows itself. For forwarded requests to succeed:
1. n8n must be actively running (`n8n start`).
2. The webhook nodes in n8n must be set to **Production** (or active in workflow testing mode).
3. The tunnel or network path between the bridge and n8n must be reachable. If n8n is offline or unreachable, the bridge returns **HTTP 502 Bad Gateway**.

### C. Free Hosting Characteristics (Render Free Tier)
- **Spindown / Cold Starts**: Free instances on Render spin down after 15 minutes of inactivity. When a new incoming request arrives, a cold start of 30–50 seconds may occur before the server responds.
- **Monthly Usage Quotas**: Render's free tier provides 750 free instance hours per month.
- **Timeouts**: If your n8n LLM agent workflows take longer than 60 seconds, ensure `UPSTREAM_TIMEOUT_MS` is appropriately tuned.

---

## 7. Integration Boundary: Base44 Free Limitations & Secure Next Steps

### The Current Boundary
This bridge provides secure endpoints for your agent workflows, but **it does not automatically connect Base44 Free to these endpoints**.

### Why `BRIDGE_API_KEY` Must NOT Be Put in Base44 Free Client Code
In Base44 Free:
- There is currently no backend server-side function runtime or server-side secret vault.
- Any environment variable, API call, or script configured directly in a browser-based SPA is visible to any end-user via browser DevTools (Network tab, Application tab, and bundled JavaScript source).
- Putting `BRIDGE_API_KEY` into Base44 Free's client-side code would expose the bridge secret to the public, allowing anyone to bypass your access controls and trigger your AI agent workloads.

### Recommended Free & Secure Next Step
To securely bridge the gap between Base44 Free and this backend bridge without incurring costs:

1. **Option A (Recommended — ₹0 Cloudflare Worker as Auth Gateway)**:
   - Deploy a free Cloudflare Worker (100,000 requests/day free).
   - Use Base44 user JWT / session tokens to authenticate the user at the Worker.
   - The Cloudflare Worker stores `BRIDGE_API_KEY` as an encrypted Secret and forwards authenticated user requests to `careerpilot-bridge`.
2. **Option B (Server-to-Server Webhook / Batch Ingestion)**:
   - Trigger the bridge from a secure backend cron or GitHub Action where `BRIDGE_API_KEY` is safely injected into a runner environment.
3. **Option C (Backend-for-Frontend with Supabase / Cloudflare / Firebase Auth)**:
   - When ready to expand, verify user identity tokens (e.g. Supabase Auth or Firebase Auth) in the bridge before routing to n8n, completely eliminating static shared client API keys.
