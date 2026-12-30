# Decisions

Recorded on 2026-12-30 from the READMEs, code and git history.

## A relay between the orchestrator and the dashboard
**Decision:** Agents post JSON events to a small Express server, which sends them on over Server-Sent Events.

**Why:** The dashboard doesn't need to know which tool runs the agents.

## Event history is a JSON file
**Decision:** The relay keeps the latest agent states, 200 tasks and 200 log lines in `HISTORY_FILE`.

**Why:** History survives a restart, and a dashboard that connects late still shows the current state.

**Trade-off:** Older events are dropped.
