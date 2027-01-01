# Changelog

## Unreleased

- Re-mirror the math.js browser build at mathjs 15.3.0 (`vendor/math.js`, `public/vendor/math.js`): the `^15.3.0` pin landed via #36 left the 15.2.0 mirror stale, so the static-host copy and the `node_modules` copy could diverge. `npm run verify` now also checks the mirror against the installed `node_modules/mathjs` browser build when `node_modules` is present.
- Mirror the math.js 15.2.0 browser build (`vendor/math.js`, `public/vendor/math.js`) and its license notice (`math-js.LICENSE.txt`) into the repository, matching the Matter.js mirror convention. `/vendor/math.js` previously 404'd on static hosting without `node_modules`; `bridge.mjs` now falls through to the mirrored copy exactly as it does for Matter.js.
- Bump `mathjs` to `^15.2.0` (PR #15) and update the engine label and docs from math.js 14 to math.js 15.

## 1.0.0 — Space port, Vercel production (2026-12-26)

- Muse Space design ported faithfully: panel + chat only, flattened sprung tilted glass panel, full 13-layer matrix underneath, labeled coins with distinct neon pathways, concise layer popouts, natural-language drops.
- Roster 386 with R.W. Yett gold coin, same rules, stalls at layer 9. Training challenge merged as connected-path reward inside chat.
- Dark-glass/gold visual detail upgrade: semantic colors, seal/Chi-Rho/Hebrew layer indices.
- Hosting: Vercel production (plinko-physics.vercel.app), GitHub master auto-deploy. Legacy external host removed from the path; zero legacy-host references in repo.

## 0.9.0 — Chat-matrix sync (BLK-3425 / BLK-3441)

- Synced Muse's exported Plinko Physics chat-driven 3D matrix prototype (`hood/artifacts/2026-12-17__muse__plinko-physics-chat-matrix` @f7f89f393a20ab6ecd85489072ee25ec912ccacd) into production as `chat-matrix.html`: chat-driven disc drops, 3D matrix under the 2D board (X categories · Y depth · Z maths↔physics rotation), gravitational disc clustering with stall/dead-end states, and a prize condition on a continuous top-to-bottom path — the ratified shape from BLK-3422.
- Side explainer cards (BLK-3423): each dropped disc gets a connected card explaining connection points and agreements, fact/inference/conjecture receipts, and suggested next drops; clicking a card queues the suggested drop.
- Topbar gains a MATRIX link from the 2D lab to the chat-matrix workspace.

## 0.8.0 — Production hardening and release gate

- Single-sourced the release version from `package.json` across the companion, the MCP server, and `GET /api/health`.
- Hardened static delivery: weak `ETag` validators, `304` revalidation, `HEAD` support, `no-cache` instead of a one-hour stale window, and a full browser hardening header set (CSP, frame, nosniff, referrer, COOP/CORP, permissions).
- Hardened request handling: NUL and malformed path rejection, directory requests answer `404`, `405` with `Allow` for wrong methods, safe integer parsing for cursors, and generic `500` responses with server-side logging.
- Bounded the append-only event ledger: atomic boot compaction that drops corrupt lines, runtime compaction once the retained window is exceeded, and a write chain that recovers after a failed append.
- Added lifecycle hardening: `EADDRINUSE`/`EACCES` messages, idempotent graceful shutdown with forced socket close, and unhandled-error logging.
- The MCP client now refuses a non-loopback `SPECTRAL_PLINKO_URL` so the bearer token cannot leave the machine, and it rejects redirects.
- Added `package-lock.json`, `.nvmrc`, `npm run verify`, and a CI matrix for Node 20 and 22 using `npm ci`.
- Added ten hardening regression tests covering headers, validators, traversal, methods, cursors, ledger compaction, body limits, the queue bound, and the MCP URL guard.
- Added `SECURITY.md`.

## 0.7.1 — Self-hosted physics engine and automated checks

- Serve the pinned Matter.js 0.20.0 engine from repository assets for both the Vercel page and local companion; preserve the upstream MIT license with both mirrored copies.
- Add regression tests for asset provenance, version, local loading, and root/public parity.
- Add a GitHub Actions workflow that installs dependencies and runs the existing test suite plus server syntax and mirrored-file checks on pull requests and pushes to master.

## 0.7.0 — Local physics and math libraries, phase 1 legibility, and a calmer interface

- Matter.js 0.20.0 and math.js 14 are installed from npm and served from `/vendor/`, so the board runs without a CDN and versions stay pinned.
- The sidebar shows live kinetic energy (Σ ½mv²) and the settled-row mean and standard deviation, both computed with math.js.
- The interface gets one consistent focus ring, calmer card surfaces, readable micro-copy, and a layout that stacks the copilot under the board on small screens.
- The multi-tenant account layer is removed; the lab is a self-contained open project again.
- Matter.js 0.20.0 is the selected standard video-game physics engine. Removed the centerward bounce-bias velocity logic; motion and bounce belong to the engine. The level rows and V guide lines remain drawings, and the bottom mark stays unclaimed.
- Added a persistent simulation status bar with the exact active/settled/archived count format and a visible text legend. Archived paths count only as archived.
- Archived paths render muted and dashed, can be hidden without deletion, and open a read-only `ARCHIVED · VIEW ONLY` inspector with recorded values only. Keyboard-accessible archived-path buttons provide inspection without relying on canvas color or pointer input.
- Added a collapsible workshop-tools region with separate Advanced tools and Custom composer sections. Closing it returns horizontal space to the desktop board and can be done with Escape.
- Added a dismissible first-run guide, accessible Path/Data/Outcome inspector tabs, a scoped drop-outcome card, and the Einstein lesson bound to the R02 fresh-drop row while preserving the unresolved R07-vs-R02 question.

## 0.6.1 — A direction of travel

- Faint lines run from the top corners of the board to one mark at the center bottom. The mark is unclaimed.
- Each peg bounce adds a horizontal velocity toward the center line. A deeper peg adds more. The rows stay level.
- A disk still stops on the first row that demands a leg it does not have. The mark does not catch a disk.

## 0.6.0 — Exports, a composer, teaching questions, proposals, and a prediction register

- Selected-disk and all-disk export writes simulation-space coordinates, events, missing legs, and the stop reason. The coordinates stay board pixels.
- The composer drops one disk through the same fall rule. A checked data receipt is the viewer saying they have one. It is not an independent dataset.
- Each row keeps its demand line and adds a teaching question. The question says no source-backed measurement is attached.
- Catalog proposals name a relationship only when both names are already in the catalog and their kinds differ. Inspecting a proposal selects those anchors. It does not drop a disk or add a link.
- A prediction records a claim, a test, an expected result, and a later outcome. Recording the outcome can focus a row. It does not move a disk.
- A future verifier payload must match the requested claim. A proved status needs an inspectable proof artifact. The page does not call a prover, and every catalog claim stays unbound.

## 0.5.9 — A view camera, lanes, a relationship graph, and a spectrum ring

- Drag empty board space to pan. The wheel and a two-finger pinch zoom around the cursor. The simulation keeps its own coordinates, and a click is mapped back through the camera.
- The drifting dots and the color wash follow a smaller share of that same camera.
- The lab cards can be reordered by their handles. The physics boxes, the math boxes, and the fusion map stay on screen.
- A theory chip dropped on lane A or lane B selects that drawing anchor. The note says the lane does not settle a disk.
- The graph draws the four relationships already listed. Choosing a node selects a catalog theory when the name is already in the catalog.
- The ring places the selected theories by spectrum. Dragging it rotates the drawing. The note says it is not a sky and it is not a force.

## 0.5.8 — Ambient dots, a color wash, and a row count

- Small gold and cyan dots drift on the canvas. A pointer nudges them. They are not disks and they do not enter the physics.
- A slow color wash sits behind the board. Reduced motion turns the drift off.
- The lab shows how many settled disks sit on each row. The tallest bar is the highest count. The line says it is a count, not a likelihood.

## 0.5.7 — A spotter, a row demand, and a workshop preview

- The bridge spotter compares legs on disks that have already settled. It names a partner that holds a missing leg. It does not call a model, drop a disk, grant a data receipt, or add a fusion link.
- Putting two disks side by side does not create a data receipt. The pair still stops where that receipt is missing.
- Each row states the legs it demands and says that no measurement is attached to that row.
- A selected disk's stop is explained from its missing-leg list. The stop is that missing leg.
- The workshop form has three checkboxes. They start unchecked. A checked data box is the viewer saying they have a receipt. The preview reads those boxes through the fall rule and does not state a measurement.

## 0.5.6 — A verdict names one claim

- The board shows a static verdict for one claim id and one statement.
- Every catalog claim stays unbound. No catalog theory has a bound Lean statement.
- The page does not call a prover. The note does not mark a disk proved.

## 0.5.5 — The connector marks every row

- The dashed connector has a waypoint on each of the eleven peg rows, plus the two anchors.
- The selected row's note restates that row's existing role: an anchor, a crossing between the anchors, or a row outside that span.
- The note is a drawing stop. It is not a force and it is not a new fusion link.

## 0.5.4 — Catalog buttons point, they do not hide

- Physics boxes, math boxes, and the fusion map stay on screen together.
- The three controls are lenses. A lens outlines one catalog and scrolls it into view.
- A typed fusion curve draws when both of its members are on the board. The lens does not turn that curve off.

## 0.5.3 — A disk stops where a demanded leg is missing

- From row 2 on, a row demands a math leg, a physics leg, and a data receipt. A disk stops on the first row that demands a leg it does not have.
- A pure-math disk stops on row 2. A physics disk with no data receipt stops on row 2. A disk with all three legs may reach the bottom floor.
- No catalog disk carries a data receipt. Stopping here is the missing receipt. It is not a measured score.

## 0.5.2 — Disks fall through all eleven rows

- Removed the per-tier floors. Every live disk can pass all eleven peg rows. One floor under row 11 catches them, and they settle there. The R label stays a conceptual tier. It is not a physical stop.

## 0.5.1 — Depth glow

- A disk's neon trail brightens with the deepest point it has reached. A disk that settles early stays dim. A disk that falls far keeps that brighter glow after it settles. The glow is visual only. It is not a force and not a ranking.

## 0.5.0 — Theory bridge, one combined view, center-out zoom

- Added Theory A and Theory B pickers. A is drawn at the top of the board and B at the bottom.
- Added a dashed connector through rows R01–R11. The connector is a drawing. It does not apply a force.
- Added the center-out zoom ladder: ontology, branches/topologies, categories, and the full spectrum.
- The viewer sees one view. A math line, a physics line, and the combined line stay visible together. The three filters are the mechanism under that view. They are not modes the viewer switches. The combined line uses the existing typed fusion links.
- Added a per-row microscope. A row pip or a click on a row opens that row.
- Drop pair places the two selected theories on the board as ordinary disks.

## 0.4.0 — Physics + Mathematics Spectral Workspace

- Replaced short-lived ten-point visual tails with retained coordinate histories sampled from the live Matter.js simulation.
- Recorded peg impacts and disk-to-disk interactions as timestamped trajectory events.
- Added disk selection, trajectory inspection, collision counts, stable identities, and JSON trajectory export.
- Added expandable physics family boxes with individual theory drops and whole-family drops.
- Added an independent mathematics spectrum and expandable mathematical concept families.
- Added a fusion view with explicitly typed mathematical/physical relationships and a visual connector overlay when matching nodes are on the board.
- Preserved the Phase 3 local companion, authenticated loopback API, shared agent room, seeded experiments, event ledger, and MCP tools.

## Scientific boundary

Board coordinates and spectrum positions are visualization metadata. They are not rankings, physical forces, evidence of equivalence, or proofs of unification. Fusion links are typed explanatory relationships; each requires its own source and justification before being treated as validated research evidence.

# Changelog

## 0.3.0 — Shared agent room and experiment ledger

- Added visible agent identity for MCP connections.
- Added one shared local room with a FIFO multi-agent command queue.
- Added active participant reporting to the board UI and MCP tools.
- Added persistent JSONL event history with incremental cursor reads.
- Recorded queue/execution events, disk changes, gravity/pause changes, and experiment lifecycle events.
- Added named experiments with 32-bit xorshift seeds for repeatable placement and launch-jitter choices.
- Added experiment export with run metadata, current board state, and retained matching events.
- Added reconnect handling for unacknowledged queued commands.
- Added standalone/hosted UI labels to distinguish the hosted demo from the local-only MCP room.
- Added tests for multi-agent FIFO attribution, event persistence, queue recovery, and seeded setup reproducibility.

## 0.2.0 — Local agent bridge

- Added a loopback-only companion service, bearer-protected command API, browser execution acknowledgements, and initial MCP tools.

## 0.1.0 — Interactive physics board

- Added Matter.js rigid-body Plinko simulation, spectral drop input, theorist presets, and local deterministic text commands.
