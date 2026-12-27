# WS Web Dashboard

**A spatial engineering console for the WFSpeed ecosystem.** One interface for dependency topology, project operations, and a structured development history. It ships as a static, read-only site and runs as a local editor from the same source tree.

| Surface | Role |
| :--- | :--- |
| **Project Atlas** | Explore provider-to-consumer relationships. Trace upstream and downstream paths without mistaking a proposed integration for a live dependency. |
| **Project Operations** | Switch between topology, Kanban, directory, and relation views. Manage project metadata and status locally, with revision checks and undo for status moves. |
| **Work Ledger** | Manage a shared Total-memory checkout locally. Group work by status, open individual records, and reject stale edits rather than overwriting concurrent changes. |
| **Development Chronicle** | Browse a continuous, searchable timeline organized into six engineering phases. Filter by phase, project or type and move between matching dates. |

## Quick start

Requires **Node.js 20 or later**. No dependency installation or frontend build step is required.

```sh
npm start
```

Open **http://127.0.0.1:4178/**. Windows users can also run the dashboard launcher at the repository root. Set `WS_DASHBOARD_PORT` to select a different port. Restart the local process after updating the server.

| Shortcut | Action |
| :--- | :--- |
| `Ctrl/Cmd + K` | Open the project and page palette on the project dashboard. |
| `Up` / `Down`, `Enter` | Navigate and select a palette result. |
| `/` | Focus search in the development chronicle. |
| Arrow keys, `Home`, `End` | Navigate the date ruler when it has focus. |

## Architecture

The editor binds to **IPv4 loopback** and serves an explicit asset allowlist. Local writes require the same origin and a matching revision. The public site has no write API. These are intentionally different deployment surfaces, not different copies of the application.

| Data | Canonical location | Publication policy |
| :--- | :--- | :--- |
| Project inventory and relationship metadata | `docs/data/projects.json` | Reviewed public snapshot. Local edits become public only if published. |
| Complete display archive | `docs/data/timeline.json` | One row per reviewed entry with its calendar day, project, phase, type and Chinese title. The overview and the development feed compute counts from these same rows. |
| Detailed history and editorial inputs | `.local/` | Local only. Excluded from Git and the static site. |
| Public ledger | `docs/data/work.json` | Empty compatibility file. Work items and editing are local only. |
| Shared working ledger | `collaboration/ws-dashboard/work-items.json` inside Total-memory | Canonical local source; never copied as-is. |

The work ledger uses the Total-memory checkout at `~/Documents/GitHub/Total-memory` by default; set `WS_MEMORY_ROOT` to override it. In local editing mode, the browser refreshes the ledger approximately every five seconds while visible. Codex can use `python scripts/memory.py work list` and `work set` from that checkout. The local server and CLI coordinate writes with a shared lock. Different machines or checkouts still require an explicitly approved private Git synchronization; the dashboard does not push on your behalf.

### Development chronology

Run `npm run timeline` to rebuild the local archive from available sibling Git checkouts. Optional local editorial inputs stay in `.local/`. The calendar interleaves projects within six engineering phases, preserves the order of work within each project and omits routine refreshes. **Those dates are not commit timestamps, delivery dates, or production telemetry.** Public figures use the published display archive and do not depend on a live connection to the local work ledger.

## Static deployment

Public display is maintained manually by Roc. Local synchronization never updates the public files or enables publication.

## Verification

```sh
npm test
```

The regression suite covers project and relationship schemas, local write boundaries, optimistic concurrency, shared-ledger isolation, chronological coverage, and directed dependency traversal. Save tests use a disposable workspace, not the live ledger.

---
**Built for WFSpeed.** Project state describes the recorded development snapshot; it is not an uptime or deployment status signal.

## Local workflow

The private registry controls project identity and development state. Planning maps from redesign_candidate. Tasks live in one private ledger. Use the local editor or revision-checked CLI. Requirements, backlog and plans are separate queues. Submit completed implementation for review before human acceptance.

Run `node timeline.mjs` after local Git synchronization. It only updates `.local/timeline.json`. The source groups in `timeline-copy.json` define the input order for `commit-copy.json`. Its calendar assigns a date and position to each approved entry by stable ID. Each slot holds a reviewed title and its metadata or an exclusion reason. Supplemental titles carry no source identifiers. Their local mappings stay in `.local/commit-copy.json`.

In `commit-log.mjs`, `localJournal()` matches available sources to approved entries. Unmatched changes stay private. `reviewedJournal()` assembles the public calendar from the approved catalog alone. Both use the same calendar. The overview and feed share the phase keys, project counts and filters in `docs/journal.mjs`. Run `npm test` to verify the published calendar against the catalog. Keep private ledger items, source dates and local mappings out of the public archive.
