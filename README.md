<div align="center">

# PingWatch

**Know your site is down before your users do.**

Uptime monitoring for websites and APIs: scheduled checks, false-alarm-proof DOWN detection,<br>
incident history and instant Discord or Slack alerts. Built on the MERN stack.

[![CI](https://github.com/piyushhvarma/PingWatch/actions/workflows/ci.yml/badge.svg)](https://github.com/piyushhvarma/PingWatch/actions/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-24%20passing-2ea44f)
![Node](https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

[**▶ Watch the demo**](https://www.loom.com/share/54b3a87254794369890b9bf0d7a0e25a) · [Features](#features) · [How it works](#how-it-works) · [Quick start](#quick-start) · [Testing](#testing) · [AI development (Code0)](#ai-development-with-code0)

<br>

<img src="docs/screenshots/dashboard.png" alt="PingWatch dashboard showing one monitor down and two up, each with a strip of its last 30 checks" width="860">

</div>

<br>

## The problem

Small teams and solo developers usually find out their site is down from an angry user. Paid monitoring tools exist, but the core job is simple:

1. **Check** every URL on a schedule.
2. **Decide reliably** when it is really down, not just one network blip.
3. **Tell someone**, and keep a record of what happened.

PingWatch does that job end to end. It was built for the Frigga Cloud Labs Software Developer Intern assignment.

## Features

| | |
| --- | --- |
| **Reliable DOWN detection** | A monitor is marked DOWN only after **3 failures in a row**, so a single blip never wakes anyone up. |
| **Background checker** | A worker checks every due monitor, records status code and latency, and turns timeouts, DNS errors and refused connections into failed checks instead of crashes. |
| **Incidents** | Every outage is recorded with when it started (the first failed check), when it ended, how long it lasted and why. |
| **Alerts** | Discord or Slack webhook messages when a monitor goes down, and again when it recovers ("back UP after 12 min"). |
| **Live dashboard** | Overall status at a glance, plus each monitor's last 30 checks, 24 h uptime, latency and last check time. Refreshes on its own. |
| **Detail page** | 24 h and 7 d uptime, average latency, a response-time chart with failed checks marked, and the incident history. |
| **Full monitor control** | Add, edit, pause, resume and delete. Choose the interval (30 s, 1, 5 or 10 min), expected status code, timeout and webhook. |
| **Accounts** | Sign up and log in with JWT auth and bcrypt-hashed passwords. Each user only ever sees their own monitors. |
| **Validation everywhere** | Every input is validated on the server with zod; field-level errors show up next to the right input. Every response uses one shape: `{ success, data \| error }`. |
| **Self-cleaning storage** | Check history expires after 7 days through a MongoDB TTL index, so the database never grows without limit. |

## Tech stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, React Router 7, Recharts, Vite 8 |
| **Backend** | Node.js 22, Express 4 |
| **Database** | MongoDB with Mongoose (MongoDB Atlas in development) |
| **Auth & validation** | JWT, bcrypt, zod |
| **Testing** | Node's built-in test runner, Supertest, mongodb-memory-server |
| **DevOps** | Docker Compose, Nginx, GitHub Actions CI |

## How it works

### Architecture

```mermaid
flowchart LR
  UI["React client"] -- "REST /api" --> API["Express API"]
  API --> DB[("MongoDB")]
  W["Checker worker"] -- "claims due monitors" --> DB
  W -- "HTTP GET" --> T["Target sites"]
  W -- "down / up alerts" --> A["Discord or Slack"]
```

The API serves the React app's requests. The checker worker runs next to it, finds monitors that are due, checks them, and writes the results back to MongoDB.

### The life of a monitor

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Pending: monitor created
  Pending --> Up: check passes
  Pending --> Down: 3 failures in a row
  Up --> Down: 3rd failure in a row (incident opened, alert sent)
  Down --> Up: check passes (incident closed, alert sent)
```

Alerts fire only on the change between UP and DOWN, never on every failed check.

### One checker tick

Every 10 seconds the worker:

1. **Claims** a due monitor with one atomic `findOneAndUpdate` that also moves its `nextCheckAt` forward. Two overlapping ticks, or two worker processes, can never check the same monitor twice.
2. **Pings** it with `fetch` and an `AbortSignal` timeout, recording the status code and latency.
3. **Saves** the check, then passes the result to a small pure function, `statusMachine.js`, which decides the next state (see the diagram above).
4. **Acts** on a change: opens or closes the incident and sends the alert.

The worker only updates the fields it owns (status, failure count, last check), so an edit the user saves during a check is never overwritten.

### Data model

| Collection | What it stores |
| --- | --- |
| `users` | Name, email, password hash |
| `monitors` | URL, interval, expected status, timeout, webhook, active flag, current status, failure count, next check time |
| `checks` | One document per ping: ok, status code, latency, error. Deleted automatically after 7 days |
| `incidents` | Start, end, duration and cause of each outage |

Uptime percentages come from a single aggregation over `checks`, grouped per monitor.

<details>
<summary><b>Project structure</b></summary>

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
    components/            MonitorForm, StatusBadge, CheckBars, LatencyChart, Header
```

</details>

<details>
<summary><b>REST API reference</b></summary>

<br>

Every response is either `{ "success": true, "data": ... }` or `{ "success": false, "error": { "message", "details?" } }`. All `/api/monitors` routes need an `Authorization: Bearer <token>` header and only ever return the caller's own monitors.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | API and database health |
| `POST` | `/api/auth/register` | Create an account, returns a token |
| `POST` | `/api/auth/login` | Log in, returns a token |
| `GET` | `/api/auth/me` | Current user |
| `GET` | `/api/monitors` | List monitors with 24 h stats and the last 30 checks |
| `POST` | `/api/monitors` | Create a monitor |
| `GET` | `/api/monitors/:id` | One monitor with 24 h and 7 d stats and recent checks |
| `PATCH` | `/api/monitors/:id` | Update, pause or resume |
| `DELETE` | `/api/monitors/:id` | Delete a monitor with its checks and incidents |
| `GET` | `/api/monitors/:id/incidents` | Incident history |

</details>

## Quick start

### Option 1: Docker (one command)

```bash
docker compose up --build
```

Open **http://localhost:8080**. This starts MongoDB, the API with its worker, and the React app served by Nginx.

### Option 2: Local development

**Requirements:** Node.js 22 (or 20.19+; Vite 8 does not run on older versions) and a MongoDB database, either local or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster. The repo includes an `.nvmrc`, so `nvm use` picks the right Node version.

```bash
# 1. API
cd server
cp .env.example .env        # then set MONGO_URI and JWT_SECRET
npm install
npm run dev                 # http://localhost:5000

# 2. Frontend (in a new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173 (proxies /api to :5000)
```

<details>
<summary><b>Environment variables</b> (<code>server/.env</code>)</summary>

<br>

| Variable | Required | Default | Purpose |
| --- | :---: | --- | --- |
| `MONGO_URI` | ✓ | | MongoDB connection string |
| `JWT_SECRET` | ✓ | | Secret for signing login tokens; use a long random string |
| `PORT` | | `5000` | API port |
| `JWT_EXPIRES_IN` | | `7d` | How long a login lasts |
| `CLIENT_ORIGIN` | | any | Frontend origin allowed by CORS; leave empty in development |
| `CHECK_TICK_MS` | | `10000` | How often the worker wakes up to look for due monitors |
| `DISABLE_WORKER` | | `false` | Run the API without the background checker |

</details>

### Try it in 2 minutes

1. Sign up, then add `https://example.com`. It turns **Up** within about 10 seconds.
2. Add `https://httpbin.org/status/503`, which always fails. After its 3rd failed check it turns **Down** and an incident appears.
3. Optional: paste a Discord webhook URL (Server settings → Integrations → Webhooks) into a monitor to get alerts.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dashboard.png" alt="Dashboard"></td>
    <td width="50%"><img src="docs/screenshots/detail.png" alt="Monitor detail page"></td>
  </tr>
  <tr>
    <td align="center"><b>Dashboard</b>: overall status and each monitor's last 30 checks</td>
    <td align="center"><b>Monitor detail</b>: uptime, response-time chart and incidents</td>
  </tr>
</table>

<p align="center"><a href="https://www.loom.com/share/54b3a87254794369890b9bf0d7a0e25a"><b>▶ Watch the full walkthrough on Loom</b></a></p>

## Testing

```bash
cd server
npm test
```

**24 tests** run against a real in-memory MongoDB and a fake local website whose status code each test controls, so they never depend on the internet. GitHub Actions runs them, plus the client lint and production build, on every push.

| Test file | What it covers |
| --- | --- |
| `statusMachine.test.js` | The core rule: no DOWN before 3 failures, DOWN exactly once, reset on success, recovery event |
| `pinger.test.js` | Success, wrong status code, timeout, refused connection |
| `statsService.test.js` | Uptime and latency maths, 0% and 100% uptime, rounding, only counting checks inside the time window |
| `api.test.js` | Auth, validation errors with field details, monitor CRUD, **ownership isolation** (user B cannot read, edit or delete user A's monitor), malformed ids, the full worker flow, incident start times, closing incidents on URL change, delete cascades |

<details>
<summary><b>Manual test checklist</b></summary>

<br>

- [x] Sign up with an invalid email or short password shows field errors
- [x] Log in with a wrong password shows "Invalid email or password"
- [x] A monitor with an `ftp://` URL is rejected
- [x] A healthy URL goes from Pending to Up within about 10 seconds
- [x] A failing URL goes Down only after the 3rd failed check
- [ ] Pause stops checks; Resume restarts them right away
- [ ] Delete asks for confirmation and removes the monitor
- [ ] Stopping the API shows "Cannot reach the server" instead of a blank page

</details>

## AI development with Code0

I used the [Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0) VS Code extension for three tasks: understanding the architecture, writing tests, and hunting bugs. I treated every answer as a suggestion, and checked it against the code or by running it before keeping anything.

| # | Task | What Code0 did well | What I caught | Result |
| :---: | --- | --- | --- | --- |
| 1 | Understand the architecture | Clear, accurate walkthrough of every layer and the worker loop | Missed the `running` guard in `tick()` and the late incident start time | README architecture tightened; start-time bug found |
| 2 | Write tests for `statsService` | Good test cases; fixed its own Jest-style first draft | A 41-day window instead of 24 h, a deleted test, an inflated test count | 7 corrected tests kept |
| 3 | Find bugs in the checker | Confirmed the start-time bug; pointed at the edit flow | Wrong fix advice, a wrong description of the second bug, 3 false alarms | 2 real bugs fixed, each with a test |

<details>
<summary><b>Task 1: Understanding the architecture</b></summary>

<br>

- **Asked:** "Explain the architecture of this project and how the checker worker works."
- **How it helped:** It gave a clear layer-by-layer overview (React client → REST `/api` → Express → MongoDB, plus the background worker) and walked through one worker tick: atomic claim, ping, save the check, run the state machine, then open or close an incident and send the alert.
- **What I verified:** I checked each claim against `checker.js`, `pinger.js`, `statusMachine.js` and `alertService.js`. The specifics were right: batch size 20, the 3-failure threshold, the response body being cancelled, and the worker only `$set`ting its own fields so user edits are not overwritten. Two things were missing:
  - It credited the atomic claim alone for handling overlapping ticks. There is also a `running` flag in `tick()` that skips a tick while the previous one is still busy. The claim prevents duplicate checks; the flag prevents ticks piling up.
  - It did not notice that `incident.startedAt` was recorded when the monitor was *declared* DOWN (the 3rd failure), not when the site actually started failing (the 1st), so every outage duration was understated by about two check intervals.
- **Outcome:** I used the overview to check and tighten the architecture section of this README. The `startedAt` issue became task 3.

<img src="docs/screenshots/code0-architecture.png" alt="Code0 architecture walkthrough" width="760">

</details>

<details>
<summary><b>Task 2: Writing tests for the stats service</b></summary>

<br>

- **Asked:** "Write tests for `server/src/services/statsService.js`."
- **How it helped:** It read the service, the `Check` model and the existing tests, then wrote test cases for the main situations: mixed results across two monitors, 0% and 100% uptime, rounding, and empty input. It also corrected its own first draft, which used Jest syntax (`describe`/`it`/`expect`) and had no database connection, by copying the in-memory MongoDB setup from `api.test.js`.
- **What I verified:** I ran the tests and read each one against the code, and found problems it did not catch:
  - Every call used `summarize(ids, HOUR * 1000)`. `HOUR` is already in milliseconds, so that is a 1000-hour (about 41-day) window, not one hour. I changed these to `24 * HOUR`, which is what the dashboard actually uses.
  - Its test for the time window failed, and it blamed "timing edge cases" and deleted the test. The real causes were the 41-day window above (a check moved 2 hours into the past was still inside it) and a wrong expectation (`summarize` returns no entry for a monitor with no checks, not a zero-filled object). Its final summary still listed window filtering as covered.
  - Along the way it changed the rounding in `statsService.js` to make a wrong expectation pass, then reverted it. I confirmed with `git diff` that the service code ended up unchanged.
  - Its summary said it added 21 tests. It added 7; the other 14 already existed.
- **Outcome:** I kept its test cases, fixed the window, and rewrote the time-window test so it checks that a check 2 hours old is left out of a 1-hour window and counted in a 3-hour one.

</details>

<details>
<summary><b>Task 3: Finding bugs in the checker worker</b></summary>

<br>

- **Asked:** "Find bugs in `server/src/worker/checker.js`. Is the incident start time accurate?"
- **How it helped:** It confirmed the start-time problem and explained it clearly: `startedAt` was `new Date()` at the 3rd failure. It also pointed me at a second area I had not looked at: what happens to an open incident when a monitor is edited mid-outage.
- **What I verified:** I wrote a failing test for each issue before changing any code, then checked every other claim against the code:
  - **Start time (real bug, but its fix advice was wrong).** It said finding the first failure would need "a larger refactor". It does not: every check is already saved in `checks`, so the oldest of the last `consecutiveFailures` checks *is* the first failure. That is a 5-line change.
  - **Edit mid-outage (real bug, but it described the wrong effect).** It said the incident would later close with an inflated duration, and that `getOne` closes it. Neither is true: the worker closes incidents, not `getOne`. And a URL change resets the monitor to `pending`, and a pending monitor that succeeds is not treated as a recovery. So the old incident was never closed and stayed "Ongoing" forever.
  - **Its 3 "minor issues" were not bugs.** The `running` flag being reset in `finally` is what *lets* the next tick run, not what skips it. `latencyMs: undefined` is simply not stored by Mongoose, and the pinger sets it to the timeout on a timeout anyway. And `CHECK_TICK_MS` (how often the worker wakes) has nothing to do with `intervalSec` (how often a monitor is checked).
- **Outcome:** Fixed both real bugs and added a test for each. I had seen the start-time bug on the live app first: a monitor's first failed check was at 12:18:12, but its incident said 12:19:25.

</details>

## Bugs found and fixed

| Bug | How I found it | Fix |
| --- | --- | --- |
| Incident start times were about 2 check intervals late, so outages looked shorter than they were | On the live app, the first failed check was at 12:18:12 but the incident said 12:19:25. Confirmed with Code0 (task 3) | The incident's `startedAt` is now the time of the first failed check in the run, read from the saved checks |
| Changing the URL of a DOWN monitor left its incident "Ongoing" forever | Code0 (task 3) flagged the edit flow; I traced it and found the real effect | `PATCH /api/monitors/:id` now closes the open incident when the URL changes |
| CI had failed on every push, while tests passed locally | Read the GitHub Actions log: `Cannot find module '.../server/tests'`. Node 22 treats `node --test tests/` as a file pattern, not a folder | The test script is now `node --test`, which finds every `*.test.js` file on any Node version |
| `npm run build` crashed on Windows with "Cannot find native binding" | Fresh install on Node 20.17. npm silently skips Vite's native module when the Node version is too old | Declared the Node requirement in `client/package.json` and `.nvmrc`, and in this README |
| The production bundle was one 698 kB JavaScript file | Vite build warning | The detail page, and the chart library with it, is now lazy-loaded: the first page load dropped to 269 kB |

## Known limitations

- **Single region:** checks run from one server, so a network problem on that server looks like an outage everywhere. Real tools confirm from several locations.
- **Worker in the API process:** simple to deploy, but heavy checking could slow API responses. The worker is a separate module and can move to its own process (set `DISABLE_WORKER=true` on the API).
- **No SSRF protection:** users can point a monitor at internal addresses (for example `http://localhost`). A production version should block private IP ranges.
- **Token in localStorage, no refresh token:** fine for this scope, but an httpOnly cookie with refresh tokens is safer.
- **GET only:** monitors cannot send custom methods, headers or bodies, or check response content.
- **Chart limit:** the detail chart shows the latest 500 checks, not a full 24 h at 30 s intervals.
- **History:** checks are kept for 7 days, so 7 d uptime is the longest window available.

## Future scope

Public status pages · multi-region checks · email and SMS alerts · keyword checks · SSL certificate expiry alerts · team workspaces

<br>

<div align="center">
<sub>Built by <a href="https://github.com/piyushhvarma">Piyush Varma</a></sub>
</div>
