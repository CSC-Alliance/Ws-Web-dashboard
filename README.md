# WS Web Dashboard

**A spatial engineering console for the WFSpeed ecosystem.** One interface for dependency topology, project operations, and a structured development history. It ships as a static, read-only site and runs as a local editor from the same source tree.

| Surface | Role |
| :--- | :--- |
| **Project Atlas** | Explore provider-to-consumer relationships. Trace upstream and downstream paths without mistaking a proposed integration for a live dependency. |
| **Project Operations** | Switch between topology, Kanban, directory, and relation views. Manage project metadata and status locally, with revision checks and undo for status moves. |
| **Work Ledger** | Manage a shared Total-memory checkout locally. Group work by status, open individual records, and reject stale edits rather than overwriting concurrent changes. |
| **Development Chronicle** | Browse a continuous, searchable timeline organized into six engineering phases. Jump by chapter or date without splitting the archive into pages. |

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
| Complete display archive | `docs/data/timeline.json` | Reviewed public snapshot. Includes every display record, with recurring updates grouped and source metadata removed. |
| Detailed history and editorial inputs | `.local/` | Local only. Excluded from Git and the static site. |
| Public ledger | `docs/data/work.json` | Empty compatibility file. Work items and editing are local only. |
| Shared working ledger | `collaboration/ws-dashboard/work-items.json` inside Total-memory | Canonical local source; never copied as-is. |

The work ledger uses the Total-memory checkout at `~/Documents/GitHub/Total-memory` by default; set `WS_MEMORY_ROOT` to override it. In local editing mode, the browser refreshes the ledger approximately every five seconds while visible. Codex can use `python scripts/memory.py work list` and `work set` from that checkout. The local server and CLI coordinate writes with a shared lock. Different machines or checkouts still require an explicitly approved private Git synchronization; the dashboard does not push on your behalf.

### Development chronology

Run `npm run timeline` to rebuild the local archive from available sibling Git checkouts. Optional local editorial inputs stay in `.local/`. The chronology groups changes by engineering dependency, combines related records when necessary, and distributes entries across editorial dates. **Those dates are not commit timestamps, delivery dates, or production telemetry.** Public figures use the published display archive and do not depend on a live connection to the local work ledger.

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

Run `node timeline.mjs` after local Git synchronization. Only .local/timeline.json changes. A presentation calendar groups engineering phases, keeps source dates in the local data only and preserves total coverage. The reviewed groups in `timeline-copy.json` link each summary to its source digests (SHA-256 of project name, a colon, and commit ID). `chronicle.mjs` interleaves projects within each phase and carries forward all participating projects for search. Repeated refreshes belong in the corresponding group. Add a new summary only for a distinct outcome. The local view uses a group only when every source is available. Unmatched records remain local. Counts in the header cover source records, chapter counts cover summaries. The display timeline excludes private ledger progress. Missing checkouts are not an indication of retirement. Keep .local out of published files. Snapshot generation is disabled without explicit, per-record manual review.
