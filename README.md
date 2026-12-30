# Agent Dashboard

A live view of what your AI agents are doing: which ones are running, which tasks are waiting or finished, and a running log.

![The dashboard with three demo agents, a task list and a log](docs/dashboard.png)

It isn't tied to one tool. Anything that can send an HTTP request can report to it: n8n, a script or a backup job.

## How it works

```mermaid
flowchart LR
    N[n8n or another tool] -->|POST /webhook/agent-event| R[Relay]
    R -->|live stream: /events| D[Dashboard]
    R --> H[(history.json)]
```

1. An agent posts a small JSON event when something changes.
2. The relay saves it and passes it on to every open dashboard.
3. A dashboard that opens later first receives the saved history, so it never starts empty.

| Folder | What it is |
|---|---|
| [`dashboard/`](dashboard) | The web page: React, TypeScript and Vite |
| [`server/`](server) | The relay: Node, Express and TypeScript |
| [`n8n/`](n8n) | A demo workflow with three agents that call Claude |

## Try it without any setup

You need Node.js 22 or newer. The dashboard shows three simulated agents until you connect a relay.

```bash
cd dashboard
npm install
npm run dev
```

Open http://localhost:5173.

## Connect real events

**1. Start the relay** in a second terminal:

```bash
cd server
npm install
npm run dev
```

It runs on http://localhost:4000. Check it at http://localhost:4000/health.

**2. Point the dashboard at it.** Create `dashboard/.env.local` with this line, then restart the dashboard:

```
VITE_FEED_URL=http://localhost:4000/events
```

**3. Send a test event** from PowerShell:

```powershell
$testEvent = @{
  type  = "agent_status"
  agent = @{
    id = "backup"; name = "Backup"; role = "Nightly backup"
    status = "running"; currentTask = "Copy the database"
    updatedAt = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
  }
} | ConvertTo-Json
Invoke-RestMethod http://localhost:4000/webhook/agent-event -Method Post -ContentType "application/json" -Body $testEvent
```

A "Backup" agent appears on the dashboard straight away.

## Events

| `type` | Sent with | `status` or `level` |
|---|---|---|
| `agent_status` | `agent`: id, name, role, status, currentTask, updatedAt | `idle`, `running`, `success`, `error` |
| `task_update` | `task`: id, agentId, title, status, createdAt | `queued`, `running`, `done`, `failed` |
| `log` | `log`: id, agentId, message, level, timestamp | `info`, `warn`, `error` |

Times are in milliseconds. The exact types are in [`server/src/types.ts`](server/src/types.ts).

## Use it with n8n

Import `n8n/agent-dashboard-demo.json` and follow the [n8n instructions](n8n/README.md). Running it calls the Claude API, which costs money.

## Before you use it outside your own computer

- **Set a secret.** Copy `server/.env.example` to `server/.env`, fill in `WEBHOOK_SECRET` and restart the relay. Senders must then add the header `Authorization: Bearer <secret>`. The relay warns `WEBHOOK_SECRET not set` at startup if it is still open.
- **Check the dashboard's address.** `CORS_ORIGIN` in the same file must match the address you open the dashboard on.
- **Keep it private.** The secret only protects sending events. Anyone who can reach `/events` can read everything the agents report, so keep the relay on a home network or VPN.

## Status

A working prototype. The relay has tests (`npm test` in `server/`); the dashboard has none yet.
