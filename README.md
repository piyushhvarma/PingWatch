# PingWatch: uptime and service health monitor

PingWatch watches your websites and APIs. Add a URL and it checks it on a schedule, records how fast it responded, marks it **DOWN** after repeated failures, logs every outage as an incident, and sends a Discord or Slack alert when a site goes down and when it recovers.

Built with the MERN stack (MongoDB, Express, React, Node.js) for the Frigga Cloud Labs Software Developer Intern assignment.

## The problem

Small teams and solo developers often find out their site is down from a user complaint. Paid monitoring tools exist, but the core job is simple: ping each URL on a schedule, decide reliably when it is really down (not just one network blip), and tell someone. PingWatch does that job end to end.

## Features

- **Accounts**: sign up and log in with JWT auth. Each user only ever sees their own monitors.
- **Monitors**: add, edit, pause, resume and delete URL checks. You set the interval (30 s, 1, 5 or 10 min), the expected status code, the timeout and an optional webhook.
- **Background checker**: a worker pings due monitors, stores latency and status codes, and handles timeouts and connection errors.
- **Reliable down detection**: a monitor is marked DOWN only after **3 failures in a row**, so one blip never triggers a false alarm.
- **Incidents**: every outage is recorded with its start time, end time, duration and cause.
- **Alerts**: Discord or Slack webhook messages when a monitor goes down and when it recovers ("back UP after 12 min").
- **Dashboard**: live status cards with 24 h uptime, latency and last check time, refreshing automatically.
- **Detail page**: 24 h and 7 d uptime, average latency, a response time chart with failed checks marked, and the incident history.
- **Validation and errors**: every input is validated on the server (zod) with per-field error messages shown in the UI, and every response uses the same `{ success, data | error }` shape.
- **Self-cleaning storage**: check history expires automatically after 7 days through a MongoDB TTL index.

## Tech stack

| Layer | Tech |
| --- | --- |
| Frontend | React 19, React Router, Recharts, Vite |
| Backend | Node.js 22, Express 4 |
| Database | MongoDB with Mongoose |
| Auth | JWT, bcrypt password hashing |
| Validation | zod |
| Testing | Node's built-in test runner, Supertest, mongodb-memory-server |
| DevOps | Docker, Docker Compose, Nginx, GitHub Actions CI |

## Architecture

```mermaid
flowchart LR
  UI[React client] -- REST /api --> API[Express API]
  API --> DB[(MongoDB)]
  W[Checker worker] -- claims due monitors --> DB
  W -- HTTP GET --> T[Target sites]
  W -- down / up --> A[Discord or Slack webhook]
```

### How the checker works

Every 10 seconds the worker:

1. **Claims** a due monitor with one atomic `findOneAndUpdate` that also pushes its `nextCheckAt` forward. Two overlapping ticks, or two worker processes, can never check the same monitor twice.
2. **Pings** it with `fetch` and an `AbortSignal` timeout, recording status code and latency. Timeouts, DNS errors and refused connections all become failed checks instead of crashes.
3. **Saves** the check, then runs the result through a pure state machine (`statusMachine.js`):
   - success: failure count resets, and a DOWN monitor becomes UP with a recovery event
   - failure: failure count increases, and on the 3rd failure in a row the monitor becomes DOWN with a down event
4. **On events**: opens or closes an incident and sends the webhook alert.

The worker only updates the fields it owns (status, failure count, last check), so an edit the user saves mid-check is never overwritten.

### Data model

| Collection | Purpose |
| --- | --- |
| `users` | name, email, password hash |
| `monitors` | URL, interval, expected status, timeout, webhook, active flag, current status, failure count, next check time |
| `checks` | one row per ping: ok, status code, latency, error. TTL index deletes rows after 7 days |
| `incidents` | start, end, duration and cause of each outage |

Uptime percentages come from a single aggregation over `checks`, grouped per monitor.

### Project structure

```
server/
  src/
    app.js                 Express app (routes, middleware), exported for tests
    index.js               DB connection, server start, worker start, graceful shutdown
    models/                User, Monitor, Check, Incident
    routes/                URL to controller mapping
    controllers/           request handling
    services/              statusMachine, pinger, alertService, statsService
    worker/checker.js      background checking loop
    middleware/            auth, validate, errorHandler
    validators/schemas.js  zod schemas
  tests/                   unit and integration tests
client/
  src/
    api.js                 single fetch wrapper (token, errors)
    AuthContext.jsx        login state
    usePolling.js          live refresh hook
    pages/                 Login, Dashboard, MonitorDetail
    components/            MonitorForm, StatusBadge, LatencyChart, Header
```

## API

All responses look like `{ "success": true, "data": ... }` or `{ "success": false, "error": { "message", "details?" } }`.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | API and DB health |
| POST | `/api/auth/register` | Create account, returns token |
| POST | `/api/auth/login` | Log in, returns token |
| GET | `/api/auth/me` | Current user |
| GET | `/api/monitors` | List monitors with 24 h stats |
| POST | `/api/monitors` | Create monitor |
| GET | `/api/monitors/:id` | Monitor, 24 h and 7 d stats, recent checks |
| PATCH | `/api/monitors/:id` | Update, pause or resume |
| DELETE | `/api/monitors/:id` | Delete monitor with its checks and incidents |
| GET | `/api/monitors/:id/incidents` | Incident history |

## Setup and running

### Option 1: Docker (one command)

```bash
docker compose up --build
```

Open http://localhost:8080. This starts MongoDB, the API with the worker, and the React app served by Nginx.

### Option 2: Local development

Requirements: Node.js 22 (or 20.19+; Vite 8 does not run on older versions) and MongoDB running locally (or a MongoDB Atlas connection string). The repo includes an `.nvmrc`, so `nvm use` picks the right version.

```bash
# 1. API
cd server
cp .env.example .env        # set MONGO_URI and JWT_SECRET
npm install
npm run dev                 # http://localhost:5000

# 2. Frontend (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173, proxies /api to :5000
```

### Try it

1. Sign up, then add `https://example.com` (stays UP).
2. Add `https://httpbin.org/status/503` (always returns 503). After 3 checks it turns DOWN and an incident appears.
3. Paste a Discord webhook URL (Server settings, Integrations, Webhooks) into a monitor to receive alerts.

## Testing

```bash
cd server
npm test
```

The tests use a real in-memory MongoDB and a fake local website whose status code the test controls, so they never depend on the internet.

| Test file | What it covers |
| --- | --- |
| `statusMachine.test.js` | Threshold logic: no DOWN before 3 failures, DOWN exactly once, reset on success, recovery event |
| `pinger.test.js` | Success, wrong status code, timeout, refused connection |
| `api.test.js` | Auth (register, duplicate email, login, wrong password, token checks), validation errors with field details, monitor CRUD, **ownership isolation** (user B cannot read, edit or delete user A's monitor), malformed ids return 404, full worker flow (3 failures open an incident, recovery closes it, uptime % is correct), delete cascades |

GitHub Actions runs the server tests and the client lint and build on every push.

### Manual test checklist

- [ ] Sign up with an invalid email or short password shows field errors
- [ ] Log in with a wrong password shows "Invalid email or password"
- [ ] Add a monitor with `ftp://` URL is rejected
- [ ] A healthy URL goes from Pending to Up within about 10 seconds
- [ ] A failing URL goes Down only after the 3rd failed check
- [ ] Pause stops checks; Resume restarts them right away
- [ ] Delete asks for confirmation and removes the monitor
- [ ] Stopping the API shows "Cannot reach the server" instead of a blank page

## Screenshots

<!-- TODO: add screenshots to docs/screenshots/ and link them here -->
| Dashboard | Monitor detail | Discord alert |
| --- | --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Detail](docs/screenshots/detail.png) | ![Alert](docs/screenshots/alert.png) |

Demo video: <!-- TODO: Loom or YouTube link -->

## AI development experience with Code0

I used the Code0 VS Code extension throughout development. For each task below: what I asked, how it helped, what I verified myself, and the outcome.

### 1. Planning the build (Planned mode)
- **Asked:**
- **How it helped:**
- **What I verified:**
- **Outcome:**

### 2. Writing API tests (Test Writer agent)
- **Asked:**
- **How it helped:**
- **What I verified:**
- **Outcome:**

### 3. Debugging the checker worker (Bug Hunter agent)
- **Asked:**
- **How it helped:**
- **What I verified:**
- **Outcome:**

### 4. Security review of auth and ownership checks (Security Reviewer agent)
- **Asked:**
- **How it helped:**
- **What I verified:**
- **Outcome:**

### 5. Understanding the architecture (Code Graph)
- **Asked:**
- **How it helped:**
- **What I verified:**
- **Outcome:**

## Bugs found and fixed

| Bug | How I found it | Fix |
| --- | --- | --- |
| `npm run build` in `client/` crashed on Windows with "Cannot find native binding" | Fresh clone on a machine with Node 20.17. CI passed because it uses Node 22. The lockfile lists `@rolldown/binding-win32-x64-msvc`, but npm silently skips optional dependencies whose `engines` field (`^20.19.0 \|\| >=22.12.0`) does not match | Added the same `engines` range to `client/package.json` so npm warns clearly, added `.nvmrc`, and corrected the Node requirement in this README |
| The production bundle was one 698 kB JavaScript file, and Vite warned about chunk size | Vite build output | The monitor detail page (and Recharts with it) is now lazy-loaded with `React.lazy`, so the login and dashboard load without the chart library |

## Known limitations

- **Single region**: checks run from one server, so a network problem on that server looks like an outage everywhere. Real tools confirm from several locations.
- **Worker in the API process**: simple to deploy, but heavy checking could slow API responses. The worker is a separate module and can move to its own process (set `DISABLE_WORKER=true` on the API).
- **No SSRF protection**: users can point a monitor at internal addresses (for example `http://localhost`). A production version should block private IP ranges.
- **Token in localStorage, no refresh token**: fine for this scope, but an httpOnly cookie with refresh tokens is safer.
- **GET only**: monitors cannot send custom methods, headers or bodies, or check response content.
- **Chart limit**: the detail chart shows the latest 500 checks, not a full 24 h at 30 s intervals.
- **History**: checks are kept for 7 days, so 7 d uptime is the longest window available.

## Future scope

Public status pages, multi-region checks, email and SMS alerts, keyword checks, SSL certificate expiry alerts, team workspaces.
