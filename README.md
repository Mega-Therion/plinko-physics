# Spectral Plinko Lab — Phase 4

A browser-based physics + mathematics spectral workspace with persistent trajectories, expandable theory families, an independent mathematics spectrum, a typed fusion view, a local companion, an MCP server for CLI agents, shared-room activity history, and seeded experiments.


## Phase 4 workspace features

- **Persistent trajectory traces:** every disk retains sampled coordinates from the actual Matter.js simulation; traces remain visible after settling. The neon trail brightens with the deepest point that disk has reached. An early settle stays dim, and a far fall keeps its brighter glow. Brightness is visual only.
- **Interaction history:** peg impacts and disk-to-disk collisions are recorded with coordinates and targets. Select a disk on the board to inspect its identity, sample count, collisions, and recent events.
- **Trajectory persistence:** recent trajectory records are saved in browser-local storage and restored as non-interactive archived paths after reload; the inspector also exports a JSON record containing disk metadata, coordinate samples, and event history. Clear removes the local archive.
- **Simulation state legibility:** a persistent status bar counts each path exactly once as active, settled, or archived beside a text legend. Archived paths are muted, dashed, view-only historical records with keyboard-accessible inspection controls.
- **Guided inspection:** a dismissible first-run guide, Path/Data/Outcome inspector tabs, a scoped drop-outcome card, and the Einstein R02 lesson explain one run without claiming a complete theory.
- **Physics family boxes:** expandable groups cover classical mechanics, fields/electromagnetism, relativity/geometry, quantum physics, and unification research. Drop one theory or an entire family.
- **Independent mathematics spectrum:** drop Euclidean geometry, algebra, calculus, differential equations, linear algebra, group theory, topology, differential geometry, tensor calculus, complex analysis, probability, functional analysis, and information geometry.
- **Fusion view:** typed relationships connect mathematical structures to physical formulations. When related nodes are on the board, those connectors stay drawn. The physics, math, and fusion controls point at one catalog. They do not hide the other two.
- **Theory bridge:** pick Theory A and Theory B. A is drawn at the top and B at the bottom, with a dashed path and a waypoint on each of rows R01–R11. The selected row's note restates that row's role. The note is a drawing stop, not a new link. The viewer sees one view: the math line, the physics line, and the combined line, all at once. The three filters are the mechanism under that view, not modes to switch. The zoom ladder has four stops, center outward: ontology, branches/topologies, categories, and the full spectrum. Click a row to open the microscope for that level. Drop pair places the two theories on the board as ordinary disks. The path is a drawing, not a force, a ranking, or an equivalence.

The claim line names one claim id. Every catalog claim stays unbound. The page does not call a prover, and it does not mark a disk proved.

The bridge spotter watches disks that have already settled. When one settled disk holds a leg another lacks, the spotter names that pair. The partner is the settled disk that holds the most of those missing legs. The note is a suggestion. It does not call a model, drop a combined disk, grant a data receipt, or add a fusion link. A viewer can dismiss the suggestion.

Each row states the legs it demands. The line also says that no measurement is attached to that row. Selecting a settled disk explains the stop in plain words from that disk's missing-leg list.

The workshop is a form for one new disk. Three checkboxes start unchecked: math, physics, and a data receipt. The preview runs the same fall rule. Checking the data box means the viewer says they have a receipt. The workshop does not invent one, and it does not state a measurement.

Gold and cyan dots drift across the board, and a slow color wash sits behind it. Neither one is a force. The row-count line shows how many settled disks are on each row. That is a count. It is not a likelihood.

Drag empty board space to pan the view. The wheel and a pinch zoom the view around the cursor. The disks stay in simulation coordinates, and a click is converted back to those coordinates. The dots and the color wash move by a smaller share of the same camera. The lab cards reorder by their handles inside the scrolling panel. Lane A and lane B select the drawing anchors. The graph draws the relationships already listed. The ring places the selected theories by spectrum and rotates when dragged. Those three drawings do not grant a data receipt, add a fusion link, or mark a disk proved.

The inspector exports one disk or every disk as JSON in board coordinates. The composer drops one disk through the same fall rule. A checked data receipt on that form is the viewer saying they have one. Each row adds a teaching question beside the demand line, and that question states that no source-backed measurement is attached. A catalog proposal appears only when both names are already in the catalog. A prediction records a claim and a later outcome. The outcome can focus a row. It does not move a disk or change the fall rule. The page still does not call a prover.

From row 2 on, a row demands a math leg, a physics leg, and a data receipt. A disk stops on the first row that demands a leg it does not have. No catalog disk carries a data receipt, so a pure-math disk and a physics disk both stop on row 2. That stop is the missing receipt. It is not a measured score. A disk with all three legs may reach the bottom floor.

Faint guide lines run from the top corners to one mark at the center bottom. They are drawings only. Matter.js owns disk motion and bounce, and the guide lines do not add velocity. The rows stay level. The mark is unclaimed. No disk is placed on it.

**Scientific boundary:** spectrum placement is visualization metadata, not a scientific ranking. Relationship links describe typed uses/formulations, not equivalence or proof of unification. Mathematical links are not simulated as forces.

## What the shared room does

- One local browser board is the shared physical simulation.
- Every MCP connection can identify itself as an agent (for example, `Safa`, `Muse`, `OmegA`, or `Chyren`).
- All connected agents use the same room and one FIFO command queue. A single open board tab executes commands in queue order and returns execution acknowledgements.
- The sidebar shows recently active collaborators and the room name.
- The companion keeps an append-only JSONL event ledger with actor, room, timestamp, command queue/execution, disk changes, gravity/pause changes, and experiment lifecycle events.
- Agents can read the participant list and event history, including a cursor for incremental reads.
- Named experiments record a seed, start/end time, physics-engine label, fixed-step setting, viewport, gravity, and random draw count.

This is multi-agent coordination on one local machine. It is not a multi-user internet service: the companion deliberately binds to `127.0.0.1`, and no LAN or public endpoint is opened. A separate companion process has a separate local room and board.

## Architecture

- `public/index.html` is the local board UI. Matter.js runs the simulation and animation in the browser.
- `public/lab-math.mjs` computes the live readouts (kinetic energy, settled-row mean and deviation) with math.js.
- `bridge.mjs` serves the board at `http://127.0.0.1:8787`, serves the installed Matter.js and math.js browser builds from `/vendor/`, and exposes the loopback-only command, state, participant, and event APIs.
- `mcp-server.mjs` exposes the APIs to MCP-compatible CLI agents over stdio.
- `vendor/matter.min.js` and `public/vendor/matter.min.js` are mirrored copies of the MIT-licensed Matter.js 0.20.0 release. The hosted board and local companion load the engine locally instead of depending on a third-party script CDN; see [Local dependency management](#local-dependency-management).
- `test/bridge.test.mjs` exercises auth boundaries, agent identity, queue/ack flow, event persistence, experiment validation, and the room UI endpoint.
- `test/hardening.test.mjs` covers response headers and validators, path traversal, method routing, cursor parsing, ledger compaction, body limits, the queue bound, and the MCP loopback guard.
- `scripts/verify.mjs` is the static release gate used by CI (`npm run verify`).
- The hosted Vercel page remains a standalone demonstration. For local CLI/MCP collaboration, open the board from the local companion URL, not the Vercel URL.

## Local dependency management

Every runtime library is installed from npm and served by this repository. The page loads no third-party script CDN, so the board runs offline once dependencies are installed.

| Library | Pin | Browser file | Served from |
|---|---|---|---|
| Matter.js | `0.20.0` (exact) | `/vendor/matter.min.js` | `node_modules/matter-js/build/matter.min.js` |
| math.js | `^15.3.0` (locked at 15.3.0) | `/vendor/math.js` | `node_modules/mathjs/lib/browser/math.js` |
| MCP server SDK | `2.5.0` (exact) | Node only, not shipped to the page | `node_modules/@modelcontextprotocol/server` |

- **One source of truth for versions:** `package.json` and `package-lock.json` pin every dependency. `npm install` (or `npm ci`, which the container entrypoint runs before starting the companion) installs exactly those versions.
- **The bridge serves the browser builds itself:** `bridge.mjs` maps `/vendor/matter.min.js` and `/vendor/math.js` to the installed package files, reads them per request, and returns them as `text/javascript` with a one-day cache and `x-content-type-options: nosniff`. The page's `script-src 'self'` CSP therefore only ever loads these same-origin files.
- **Mirrored fallback for both engines:** `vendor/` and `public/vendor/` hold byte-identical copies of the MIT-licensed Matter.js 0.20.0 build and license file, plus the Apache-2.0 math.js 15.3.0 browser build and its license notice. If the installed package file is missing — for example the repository is served by a plain static host with no `node_modules` — the bridge falls through to the mirrored copy under `public/`.
- **Both entrypoints stay in step:** the local companion page `public/index.html` and the repository-root `index.html` request the same relative `./vendor/...` paths, and `test/engine-assets.test.mjs` fails if the two entrypoints or the mirrored assets drift apart.
- **Refreshing the mirrors after a version bump:** update the pin in `package.json`, run `npm install`, copy `node_modules/matter-js/build/matter.min.js` and `node_modules/matter-js/LICENSE` into both `vendor/` and `public/vendor/` (`matter-js.LICENSE.txt`), copy `node_modules/mathjs/lib/browser/math.js` and `node_modules/mathjs/lib/browser/math.js.LICENSE.txt` into both `vendor/` and `public/vendor/` (`math-js.LICENSE.txt`), then run `npm test`.
- Google Fonts is the only remaining network request in the page. It is optional; the layout falls back to system fonts when it is blocked.

## Requirements

- Node.js 20 or later
- npm
- A modern browser. Matter.js 0.20.0 and math.js 15 are installed from npm (`npm install`) and served locally from `/vendor/` by `bridge.mjs`; both browser builds are also mirrored in the repository, so the hosted board runs them without `node_modules`. Google Fonts is optional and the page falls back to system fonts without it.

## Start the shared local board

From this directory, run the included verification/setup script (it installs dependencies, executes the tests, and prints the MCP config for the named agent):

```bash
SPECTRAL_PLINKO_AGENT_NAME=Safa bash scripts/install-local.sh
```

Then start the local companion in a terminal:

```bash
npm start
```

Open `http://127.0.0.1:8787` in your browser and leave the companion terminal running. The first run creates a 256-bit random control token at:

```text
~/.config/spectral-plinko-lab/token
```

The event ledger is stored at:

```text
~/.local/share/spectral-plinko-lab/events.jsonl
```

The config directory and token are created with owner-only permissions. The data directory is private to the local account. Do not publish or share the token or event ledger if it contains sensitive experiment notes.

## Connect multiple CLI agents

Add the same MCP server command to each agent's MCP configuration, but give each process a distinct identity. Example for Safa:

```json
{
  "mcpServers": {
    "spectral-plinko": {
      "command": "node",
      "args": ["/absolute/path/to/spectral-plinko-lab-phase3/mcp-server.mjs"],
      "env": {
        "SPECTRAL_PLINKO_AGENT_NAME": "Safa"
      }
    }
  }
}
```

Use the same absolute `mcp-server.mjs` path for Muse, OmegA, Chyren, and other agents, changing only `SPECTRAL_PLINKO_AGENT_NAME`. Alternatively, an agent can call `plinko_identify_agent` after it connects. The MCP server reads the companion token file automatically; no token needs to be copied into agent config.

The browser must remain open while agents operate the board. Restart the MCP host after adding or changing server configuration.

To print a ready-to-copy MCP configuration for a named agent:

```bash
SPECTRAL_PLINKO_AGENT_NAME=Safa npm run mcp-config
```

For a non-default port, set `PORT` when starting the companion and `SPECTRAL_PLINKO_URL` in the MCP server environment to the same loopback URL. If you set `SPECTRAL_PLINKO_TOKEN` manually, pass the same value to the MCP process.

## MCP tools

| Tool | Purpose |
|---|---|
| `plinko_identify_agent` | Set the visible identity for this MCP connection |
| `plinko_get_state` | Read the current board, positions, velocities, trails, room and experiment metadata |
| `plinko_get_participants` | List recently active agents in the shared room |
| `plinko_get_events` | Read the persistent event ledger with cursor pagination |
| `plinko_command` | Send a supported natural-language board command |
| `plinko_drop_disk` | Drop one named disk at a normalized spectrum coordinate |
| `plinko_drop_batch` | Drop 1–20 specified disks in one board update |
| `plinko_set_gravity` | Adjust gravity from 25% to 200% |
| `plinko_pause` / `plinko_resume` | Pause or resume the simulation |
| `plinko_clear` | Clear all disks |
| `plinko_start_experiment` | Start a named, seeded experiment |
| `plinko_stop_experiment` | Mark the active experiment complete |
| `plinko_export_experiment` | Export experiment metadata, current state, and retained matching events as JSON |

## Example shared workflow

1. Safa calls `plinko_identify_agent` with `Safa`.
2. Muse calls `plinko_identify_agent` with `Muse`.
3. One agent starts an experiment: `plinko_start_experiment({"name":"Information tension comparison","seed":20261211})`.
4. Agents drop disks or set simulation parameters. Their actions run in FIFO order on the same board.
5. Either agent inspects `plinko_get_state`, `plinko_get_participants`, and `plinko_get_events`.
6. Stop the run with `plinko_stop_experiment`, then call `plinko_export_experiment` to capture its metadata and event history.

All agents share the same local control token and have the same command permissions. Agent names are self-declared display labels, not cryptographically verified identities. The command queue serializes operations; it does not resolve scientific disagreements or provide role-based approval. Coordinate before destructive actions such as `plinko_clear`.

## Reproducibility boundary

A seed controls the local pseudorandom choices used for random drop placement and launch jitter during an active experiment. The run also records the viewport, gravity, fixed-step frequency, and Matter.js version label. This makes experiment setup inspectable and much more repeatable, but it does **not** promise bit-identical trajectories across browsers, machines, frame scheduling, or engine versions. The event ledger records observed actions and state changes; it is not a complete per-frame deterministic replay file.

## Local HTTP API

All routes are on `127.0.0.1:8787` by default.

Browser-only routes are same-origin restricted:

- `GET /api/health` — local companion health and room.
- `GET /api/team` — recently active collaborators and experiment metadata for the UI.
- `GET /api/commands?latest=1` and `GET /api/commands?after=<id>` — browser command queue.
- `POST /api/state` — browser state heartbeat.
- `POST /api/ack` — browser command acknowledgement and state update.

Agent routes require the local bearer token:

- `POST /api/command` — enqueue a validated command.
- `GET /api/state` — inspect the live board state.
- `GET /api/command/<id>` — poll execution acknowledgement.
- `GET /api/participants` — list recently active named agents.
- `GET /api/events?after=<id>&limit=<1..200>` — query the append-only event ledger; responses include `oldestId` and `latestId` so clients can detect retention gaps.

The API intentionally has no CORS allowance and never binds to a public interface. Do not reverse-proxy or expose the companion to the internet. The bearer token is a local machine credential.

## Scientific boundaries

Matter.js 0.20.0 is the selected standard video-game physics engine. It simulates 2D rigid-body motion and collisions; motion and bounce belong to the engine, while the gate remains the stopping authority. Spectral coordinates and conceptual depth tiers are visualization metadata; they are not empirical rankings of scientific theories or evidence that a theory has achieved unification. The natural-language parser is deterministic and local, not an LLM. An LLM-backed copilot can be added without moving physics frames through an AI service.

## Production hardening and operations

- **Single version source.** `package.json` is the only place the release version lives; the companion, the MCP server, and `GET /api/health` report it, and `npm run verify` checks it is a semver string.
- **Reproducible installs.** `package-lock.json` is committed and CI uses `npm ci`. Node.js 20 and 22 are both tested; `.nvmrc` pins 22 for local work.
- **Static delivery.** Every static response is revalidated (`cache-control: no-cache`) and carries a weak `ETag`, so a release is visible immediately and repeat loads answer `304 Not Modified`. `HEAD` is supported.
- **Browser hardening headers.** HTML and assets are served with a restrictive CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, and a minimal `Permissions-Policy`. JSON API responses carry the same baseline headers plus `cache-control: no-store`.
- **Path handling.** Requests are decoded once, NUL bytes and malformed escapes are rejected, and resolved paths must stay inside `public/`; directory requests answer `404`.
- **Bounded state.** Request bodies are capped at 32 KiB, the command queue at 80 entries, command history at 300, and the event ledger at 5000 events. The ledger is compacted atomically at boot (dropping corrupt lines) and again at runtime once the retained window is exceeded, so both the file and the boot read stay bounded.
- **Predictable failures.** Unknown API routes answer `404`, wrong methods answer `405` with `Allow`, oversized bodies `413`, and internal errors answer a generic `500` while the detail is logged server-side.
- **Loopback only.** The companion binds `127.0.0.1` and rejects cross-origin browser calls. The MCP client refuses a `SPECTRAL_PLINKO_URL` that is not `127.0.0.1`, `::1`, or `localhost`, so the local bearer token cannot be sent to a remote host. Do not put this process behind a public reverse proxy.
- **Lifecycle.** Startup reports the port, token path, and ledger retention. `SIGINT`/`SIGTERM` close the listener, force-close leftover sockets after three seconds, and exit; unhandled rejections and uncaught exceptions are logged. `EADDRINUSE` produces a clear message instead of a stack trace.
- **Release gate.** `npm run verify` checks every `.mjs` file with `node --check`, verifies the root/`public` HTML and Matter.js mirrors are byte-identical, and confirms the lockfile, engine floor, and version format. CI runs it before `npm test` on Node 20 and 22.

Known limits: the inline application script requires `script-src 'unsafe-inline'`, and Google Fonts is an optional cosmetic CDN. Splitting the single-file page into external modules would allow a stricter CSP; that refactor is not part of this release. See `SECURITY.md` for the threat model.

## Tests and MCP inspection

```bash
npm ci
npm run verify
npm test
```

Lint the Node-side and browser-side modules with the ESLint flat config in `eslint.config.mjs` (vendored builds under `vendor/` and `public/vendor/` are ignored):

```bash
npm run lint
```

To inspect the MCP server with the official MCP Inspector after dependencies are installed:

```bash
npx @modelcontextprotocol/inspector node ./mcp-server.mjs
```

The MCP server uses the official TypeScript server SDK v2 package and stdio factory entry point.
