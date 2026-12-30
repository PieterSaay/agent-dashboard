# Agent Dashboard

Live dashboard for watching several AI agents work. n8n, or another orchestrator, posts events to a relay, which passes them to the dashboard.

## Stack
- `dashboard/`: React 19, TypeScript, Vite, oxlint
- `server/`: webhook relay in Node, Express 5 and TypeScript. Sends Server-Sent Events (SSE).
- `n8n/`: demo workflow to import, with three agents that call Claude

Flow: n8n → `POST /webhook/agent-event` → relay → SSE on `/events` → dashboard

## Commands
From `server/`:
- `npm install`: once per clone
- `npm run dev`: relay on http://localhost:4000, health check on `/health`
- `npm run build`, `npm start`
- `npm test`: starts the real relay in a temporary folder and sends it events
- Settings: copy `.env.example` to `.env` and set `WEBHOOK_SECRET`. The relay reads `.env` from the folder it starts in; real environment variables win.

From `dashboard/`:
- `npm install`: once per clone
- `npm run dev`, `npm run build`, `npm run lint`
- Set `VITE_FEED_URL=http://localhost:4000/events` in `.env.local` for the real feed. Without it, the dashboard shows simulated agents.

The dashboard has no automated tests yet.

## Rules
- The event shapes exist twice: `server/src/types.ts` and `dashboard/src/types/agent.ts`. Change both together, and the n8n workflow too.
- Always set `WEBHOOK_SECRET` when the relay can be reached from outside localhost.
- API keys and the webhook secret live in n8n credentials or `.env`, never in the workflow file.

## Gotchas
- `.env.example` sets `CORS_ORIGIN=http://localhost:5173`. A dashboard on another address stays offline until you change it.
- `/events` has no login. CORS only limits browsers, so put the relay behind a proxy with authentication before exposing it.
- The n8n workflow had not been tested in a real n8n when its README was written.

## Current focus
Not set.
