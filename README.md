# Incident Black Box

A small app that shows what changed before production broke, who owns the affected service, and what to roll back first.

Live demo: https://incident-black-box.onrender.com

The free Render service may take a little time to wake up on the first load.

## Screenshots

| Dashboard | Incident detail |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.svg) | ![Incident detail](docs/screenshots/incident-detail.svg) |

| Services | Change log |
| --- | --- |
| ![Services](docs/screenshots/services.svg) | ![Change log](docs/screenshots/changes.svg) |

## Features

- Dashboard with open incidents, severity, owner, and recent changes.
- Services page with health, owners, and dependencies.
- Change log for deployments, config changes, feature flags, and alerts.
- Incident page with a 6 hour timeline before the incident.
- Simple score that ranks the most suspicious change and shows the reasons.
- Blast radius, rollback checklist, resolve flow, and postmortem draft.
- Demo data loads automatically.

## Tech stack

- MongoDB with Mongoose
- Express.js
- React.js with Vite
- Node.js

## Run locally

```bash
cd server
npm install
npm start
```

In another terminal:

```bash
cd client
npm install
npm run dev
```

Open http://localhost:5173

## Storage

The live app is hosted on Render. MongoDB is not hosted yet.

For now, the live demo uses in-memory storage. Demo data loads again after a restart, and new changes reset when the service restarts or wakes from sleep.

To use permanent storage, create a MongoDB Atlas database and set `MONGODB_URI` in Render environment variables. You can also set it in `server/.env` for local use. Never commit a real `.env` file.

## Tests

```bash
cd server
npm test
```
