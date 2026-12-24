# Incident Black Box

When production breaks, Incident Black Box answers one question fast: **what changed just before this incident, who owns the affected service, and what should we roll back first?**

It is a small MERN app for on-call engineers. It records services with owners, change events (deployments, config changes, feature flags, alerts), and incidents. For each incident it builds an investigation view: a what-changed timeline for the 6 hours before the incident, an explainable suspicious-change ranking, the blast radius, a persistent rollback checklist, and a postmortem draft you can copy.

## Live demo

**Live demo: https://incident-black-box.onrender.com**

Hosted on Render's free tier as a single web service, so the first load
after a period of inactivity can take a little while to wake up. See
"Deployment and storage" below for how it is hosted and where the data lives.

## Screenshots

**Incident overview** — counts, open incidents with owners, recent changes.

![Incident overview dashboard](docs/screenshots/dashboard.svg)

**Incident investigation** — most suspicious change, evidence timeline,
ranking with reasons, blast radius, rollback checklist.

![Incident investigation screen](docs/screenshots/incident-detail.svg)

**Services** — registry with owners, health and dependencies.

![Services registry](docs/screenshots/services.svg)

**Change log** — deployments, config changes, flags and alerts with rollback steps.

![Change log](docs/screenshots/changes.svg)

## Features

- Dashboard with critical/open incident counts, services at risk, changes in the last 24 hours, and open incidents with owners.
- Services page: list services with owner, backup owner, health and dependencies; add a service with validation (name and owner required, name unique).
- Changes page: record deployments, config changes, feature flag changes and alerts, each with actor, time and a rollback step.
- Incident detail (the main screen):
  - Most suspicious change with score and plain-words reasons.
  - What-changed timeline for the affected service and its dependencies, 6 hours before the incident.
  - Ranking of every change in the window with reasons.
  - Blast radius: affected service, its dependencies, and services that depend on it.
  - Rollback checklist that saves to the server immediately and survives refresh.
  - Resolve flow with a resolution note and resolved time.
  - Generated postmortem draft with a copy button.
- Seed scenario that works in seconds, plus a "Reset demo data" button.
- Loading, empty and error states on every screen.

## Tech stack

- **MongoDB** with Mongoose models (`Service`, `ChangeEvent`, `Incident`)
- **Express.js** REST API
- **React.js** with Vite and React Router
- **Node.js** (built-in `node:test` for backend tests)

## Architecture

```text
incident-black-box/
  client/                 React + Vite frontend
    src/
      pages/              Dashboard, Services, Changes, IncidentDetail
      components/         shared UI helpers (loading/error/empty, badges)
      api.js              fetch wrapper for the REST API
  server/                 Node + Express API
    index.js              entry point
    src/
      app.js              Express app factory
      routes/api.js       all REST routes + validation
      models/             Mongoose schemas
      services/
        investigation.js  suspicious-change scoring + postmortem generation
        seedData.js       demo seed scenario
      store/
        mongoStore.js     MongoDB-backed store
        memoryStore.js    in-memory demo store (auto-seeded)
        index.js          picks MongoDB if reachable, else demo store
    test/                 node:test suites for scoring and the API
  docs/screenshots/       README screenshots (SVG with embedded image)
  package.json            root build/start scripts for deployment
  render.yaml             Render Blueprint (single free web service)
```

The store layer is the one deliberate piece of indirection: routes talk to a small store interface, and the server uses MongoDB when `MONGODB_URI` is set and reachable, otherwise a clearly labelled in-memory demo store so the app still runs end to end with zero setup.

## Setup

Requirements: Node.js 18+ and npm. MongoDB is optional for the demo.

```bash
# backend
cd server
npm install
cp .env.example .env   # optional: add a real MONGODB_URI for persistence
npm start              # API on http://localhost:5000

# frontend (new terminal)
cd client
npm install
npm run dev            # app on http://localhost:5173
```

Open http://localhost:5173. The seed incident **"Checkout payments failing"** is created automatically. Click it to see the investigation.

### Demo mode vs MongoDB

- **No `MONGODB_URI`** (or MongoDB unreachable): the server uses an in-memory demo store, auto-seeds the demo scenario, and `GET /api/health` reports `"store": "memory-demo"`, `"dbConnected": false`. Data resets on server restart. The dashboard shows a demo-mode notice.
- **`MONGODB_URI` set and reachable** (for example a MongoDB Atlas connection string in `server/.env`): data persists in MongoDB and health reports `"store": "mongodb"`, `"dbConnected": true`. The demo scenario is seeded only if the database is empty.

Never commit a real `.env`. Only `.env.example` with fake values belongs in git.

## Seed data and demo walkthrough

The seed creates four services (`checkout-api` owned by Rahul, `payments-api`, `inventory-api`, `notification-worker`), with `checkout-api` depending on `payments-api` and `inventory-api`. Before the critical "Checkout payments failing" incident:

- 25 minutes before: deployment `checkout-api v2.4.1` (rollback: redeploy v2.4.0)
- 50 minutes before: config change on `payments-api`, payment timeout 2000ms to 500ms (rollback: restore 2000ms)
- 3 hours before: an unrelated feature-flag change on `notification-worker` (outside the investigation, since it is not a dependency)
- 4 hours before: a brief inventory latency alert with no rollback step recorded

Expected result: the checkout deployment ranks first (score 90), the payments config change second (score 55). Tick a rollback step, refresh, and the tick stays. Then copy the postmortem draft.

## How suspicious-change ranking works

No black-box AI claim. Simple points, with the reasons shown next to every change:

| Signal | Points |
| --- | --- |
| Change is on the affected service itself | +40 |
| Change is on a dependency of the affected service | +20 |
| Deployment / config change / feature flag / alert | +25 / +20 / +15 / +5 |
| Within 30 min / 2 hours / 6 hours before the incident | +25 / +15 / +5 |
| No rollback step recorded | +10 |

The displayed score is capped at 100. The logic lives in one file, `server/src/services/investigation.js`, so it is easy to read and defend.

## API routes

```text
GET    /api/health                       status, dbConnected, store mode
GET    /api/dashboard                    counts, open incidents, recent changes
GET    /api/services
POST   /api/services                     name + owner required, name unique
GET    /api/changes
POST   /api/changes                      service, type, title, actor, occurredAt required
GET    /api/incidents
POST   /api/incidents                    title + service required
GET    /api/incidents/:id/investigation  timeline, ranking, blast radius, postmortem
PATCH  /api/incidents/:id/checklist      save rollback checklist ticks
PATCH  /api/incidents/:id/resolve        status, resolution note, resolved time
POST   /api/seed                         reset to the demo scenario
```

Every POST validates required fields and returns a clear `400` message.

## Tests

```bash
cd server
npm test
```

Backend tests cover the scoring rules, the seed ranking (checkout deployment first, payments config second), and the full API flow: health, dashboard, seed, investigation, checklist persistence, resolve, and validation errors.

Production client build:

```bash
cd client
npm run build
```

## Deployment and storage

**Where the app is hosted:** Render, as one free Node web service named
`incident-black-box` (Blueprint in `render.yaml`). The build installs and
builds the React client, installs the server dependencies, and Express then
serves both the built frontend (`client/dist`) and the `/api` routes from the
same service. Health check: `GET /api/health`. Render provides the `PORT`;
`NODE_ENV=production` is set in the Blueprint.

**Where MongoDB is hosted:** nowhere yet. There is no MongoDB Atlas cluster
behind this project today. The deployed demo runs on the in-memory demo
store, so the seed scenario always loads, but anything you add or tick resets
whenever the free service restarts or wakes from sleep. That is fine for a
demo and keeps the deploy at zero cost and zero setup.

To make data persist later:

1. Create a free MongoDB Atlas cluster (M0) and a database user.
2. Allow network access from anywhere (`0.0.0.0/0`), since Render free
   services do not have a fixed outbound IP.
3. In the Render dashboard, set the `MONGODB_URI` environment variable to
   the Atlas connection string and redeploy. `GET /api/health` will then
   report `"store": "mongodb"`, `"dbConnected": true`.

## How this was built

This started as a planned project idea. The Code0 VS Code extension was used only for the initial setup planning and scaffold attempt (project structure, client/server folders, health-route plan). The implementation in this repo was then built and verified directly: API endpoints checked with curl, ranking checked against the seed scenario by hand, backend tests run, and the production client build verified. No Code0 activity beyond that initial setup planning is claimed.

## Limitations and next steps

- Demo data only. No real cloud, GitHub, deployment or monitoring integrations yet; changes and incidents are entered through the UI/API.
- The ranking is a transparent heuristic, not a root-cause proof. It tells you what to check first, not what definitely broke.
- No authentication or roles. Anyone with the link can edit data, so do not expose it publicly with real data.
- In-memory demo mode loses data on restart by design. Use MongoDB Atlas for persistence.
- Next steps: ingest deploys/alerts from real systems, service dependency graph view, incident notifications, and auth with team roles.
