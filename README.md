# PingWatch: uptime and service health monitor

PingWatch watches your websites and APIs. Add a URL and it checks it on a schedule, records how fast it responded, marks it **DOWN** after repeated failures, logs every outage as an incident, and sends a Discord or Slack alert when a site goes down and when it recovers.

Built with the MERN stack (MongoDB, Express, React, Node.js) for the Frigga Cloud Labs Software Developer Intern assignment.

**Demo video:** [Watch the walkthrough on Loom](https://www.loom.com/share/54b3a87254794369890b9bf0d7a0e25a)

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
| `statsService.test.js` | Uptime and average latency maths, 0% and 100% uptime, rounding, only counting checks inside the time window |
| `api.test.js` | Auth (register, duplicate email, login, wrong password, token checks), validation errors with field details, monitor CRUD, **ownership isolation** (user B cannot read, edit or delete user A's monitor), malformed ids return 404, full worker flow (3 failures open an incident, recovery closes it, uptime % is correct), incidents start at the first failed check, changing a DOWN monitor's URL closes its incident, delete cascades |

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

**Dashboard**: overall status, and each monitor's last 30 checks, 24 h uptime and latency.

![Dashboard](docs/screenshots/dashboard.png)

**Monitor detail**: uptime stats, response time chart (red dots are failed checks) and incident history.

![Monitor detail](docs/screenshots/detail.png)

**Demo video:** [Watch the walkthrough on Loom](https://www.loom.com/share/54b3a87254794369890b9bf0d7a0e25a)

## AI development experience with Code0

I used the Code0 VS Code extension to understand, review, test and debug the code. I treated every answer as a suggestion: for each task below I note what I asked, how it helped, what I checked myself against the code or by running it, and what changed as a result.

### 1. Understanding the architecture
- **Asked:** "Explain the architecture of this project and how the checker worker works."
- **How it helped:** It gave a clear layer-by-layer overview (React client → REST `/api` → Express → MongoDB, plus the background worker) and walked through one worker tick: atomic claim, ping, save the check, run the state machine, then open or close an incident and send the alert.
- **What I verified:** I checked each claim against `checker.js`, `pinger.js`, `statusMachine.js` and `alertService.js`. The specifics were right: batch size 20, the 3-failure threshold, the response body being cancelled, and the worker only `$set`ting its own fields so user edits are not overwritten. Two things were missing:
  - It credited the atomic claim alone for handling overlapping ticks. There is also a `running` flag in `tick()` that skips a tick while the previous one is still busy. The claim prevents duplicate checks; the flag prevents ticks piling up.
  - It did not notice that `incident.startedAt` is recorded when the monitor is *declared* DOWN (the 3rd failure), not when the site actually started failing (the 1st), so every outage duration is understated by about two check intervals.
- **Outcome:** I used the overview to check and tighten the Architecture section of this README. The `startedAt` issue became task 3 below.

![Code0 architecture walkthrough](docs/screenshots/code0-architecture.png)

### 2. Writing tests for the stats service
- **Asked:** "Write tests for `server/src/services/statsService.js`."
- **How it helped:** It read the service, the `Check` model and the existing tests, then wrote test cases for the main situations: mixed results across two monitors, 0% and 100% uptime, rounding, and empty input. It also corrected its own first draft, which used Jest syntax (`describe`/`it`/`expect`) and had no database connection, by copying the in-memory MongoDB setup from `api.test.js`.
- **What I verified:** I ran the tests and read each one against the code, and found problems it did not catch:
  - Every call used `summarize(ids, HOUR * 1000)`. `HOUR` is already in milliseconds, so that is a 1000-hour (about 41-day) window, not one hour. I changed these to `24 * HOUR`, which is what the dashboard actually uses.
  - Its test for the time window failed, and it blamed "timing edge cases" and deleted the test. The real causes were the 41-day window above (a check moved 2 hours into the past was still inside it) and a wrong expectation (`summarize` returns no entry for a monitor with no checks, not a zero-filled object). Its final summary still listed window filtering as covered.
  - Along the way it changed the rounding in `statsService.js` to make a wrong expectation pass, then reverted it. I confirmed with `git diff` that the service code ended up unchanged.
  - Its summary said it added 21 tests. It added 7; the other 14 already existed.
- **Outcome:** I kept its test cases, fixed the window, and rewrote the time-window test so it checks that a check 2 hours old is left out of a 1-hour window and counted in a 3-hour one. The suite now has 22 passing tests.

### 3. Finding bugs in the checker worker
- **Asked:** "Find bugs in `server/src/worker/checker.js`. Is the incident start time accurate?"
- **How it helped:** It confirmed the start-time problem and explained it clearly: `startedAt` is `new Date()` at the 3rd failure. It also pointed me at a second area I had not looked at: what happens to an open incident when a monitor is edited mid-outage.
- **What I verified:** I wrote a failing test for each issue before changing any code, then checked every other claim against the code:
  - **Start time (real bug, but its fix advice was wrong).** It said finding the first failure would need "a larger refactor". It does not: every check is already saved in `checks`, so the oldest of the last `consecutiveFailures` checks *is* the first failure. That is a 5-line change.
  - **Edit mid-outage (real bug, but it described the wrong effect).** It said the incident would later close with an inflated duration, and that `getOne` closes it. Neither is true: the worker closes incidents, not `getOne`. And a URL change resets the monitor to `pending`, and a pending monitor that succeeds is not treated as a recovery. So the old incident was never closed and stayed "Ongoing" forever.
  - **Its 3 "minor issues" were not bugs.** The `running` flag being reset in `finally` is what *lets* the next tick run, not what skips it. `latencyMs: undefined` is simply not stored by Mongoose, and the pinger sets it to the timeout on a timeout anyway. And `CHECK_TICK_MS` (how often the worker wakes) has nothing to do with `intervalSec` (how often a monitor is checked).
- **Outcome:** Fixed both real bugs and added a test for each (24 tests pass). I verified the start-time bug on the live app first: a monitor's first failed check was at 12:18:12, but its incident said 12:19:25.

## Bugs found and fixed

| Bug | How I found it | Fix |
| --- | --- | --- |
| `npm run build` in `client/` crashed on Windows with "Cannot find native binding" | Fresh clone on a machine with Node 20.17. CI passed because it uses Node 22. The lockfile lists `@rolldown/binding-win32-x64-msvc`, but npm silently skips optional dependencies whose `engines` field (`^20.19.0 \|\| >=22.12.0`) does not match | Added the same `engines` range to `client/package.json` so npm warns clearly, added `.nvmrc`, and corrected the Node requirement in this README |
| Incident start times were about 2 check intervals late, so outages looked shorter than they were | Testing on the live app: the first failed check was at 12:18:12 but the incident said 12:19:25. Confirmed with Code0 (task 3) | When a monitor goes DOWN, the incident's `startedAt` is now the time of the first failed check in the run, read from the saved checks |
| Changing the URL of a DOWN monitor left its incident "Ongoing" forever | Code0 (task 3) flagged the edit flow; I traced it and found the real effect: the reset to `pending` means the next success is not seen as a recovery | `PATCH /api/monitors/:id` now closes the open incident when the URL changes |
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
