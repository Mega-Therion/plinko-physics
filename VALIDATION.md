# Phase 4 validation record

## 0.8.0 — Production hardening and release gate

Verified on 2026-12-12 in the local container:

- `npm run verify`: **33/33 checks passed** — `node --check` on the companion, MCP server, every `scripts/*.mjs`, and every `public/*.mjs`; byte-identical root/`public` HTML and Matter.js mirrors; lockfile present; engine floor; semver format.
- `npm test`: **131/131 tests passed** (121 existing + 10 new hardening tests).
- New coverage: hardening headers, ETag/`304` revalidation, `HEAD` bodies, path traversal, malformed escapes, directory and missing-file responses, `404`/`405` routing with `Allow`, junk cursor fallbacks, boot ledger compaction (5200 seeded events + one corrupt line → 5000 retained, mode `0600`), 32 KiB body cap (`413`), malformed JSON (`400`), queue bound (`80` accepted, `81st` → `429`), and the MCP non-loopback URL guard.
- Live preview: `/` answered `200` with `cache-control: no-cache`, an `ETag`, CSP, `X-Frame-Options: DENY`, nosniff, referrer, COOP/CORP, and Permissions-Policy; the board canvas rendered with no console errors; `/vendor/matter.min.js` answered `200` as `text/javascript`.
- Companion log reports version `0.8.0` and ledger retention `5000`.
- Not verified here: a public deployment. The companion is loopback-only by design, and the hosted page has no deploy target configured in this repository.

## 0.7.1 — Static engine asset and CI coverage

- Added a locally served Matter.js 0.20.0 build and retained its upstream MIT license in both hosted and companion asset trees.
- Added regression coverage for the pinned version, license notice, local script path, and byte-identical root/public copies.
- Added a GitHub Actions workflow for `npm test`, server syntax checks, and mirrored-file parity. Run #2 passed: **89/89 tests**, `node --check bridge.mjs`, `node --check mcp-server.mjs`, and all HTML/engine/license parity checks.
- The protected Vercel preview could not be inspected anonymously during this pass: the live request redirected to Vercel login. No deployment-protection setting was changed.
- Vercel auto-builds for this branch are currently rejected by the team's build-rate limit. The last successful branch preview predates the self-hosted asset commit; the 0.7.1 preview is therefore **not yet deployed or browser-verified**.

## Automated checks

- `node --test`: **75/75 passed** (2026-12-11, includes the one combined view, the depth-glow curve, the three-leg fall rule, the catalog lenses, a waypoint on every peg row, the unbound claim verdict, the bridge spotter, the row evidence line, the workshop preview, the ambient dot field, the settled-row count, the view camera, the lane selection, the relationship graph, the spectrum ring, the trajectory export, the row teaching questions, the prediction register, the catalog proposals, and the composer).
- `node --check bridge.mjs`: passed.
- `node --check mcp-server.mjs`: passed.
- Inline browser module extracted from `index.html` and checked with `node --check`: passed.
- `public/index.html` is kept byte-identical to the root `index.html`.

## Added UI coverage

Browser-local trajectory snapshots are capped to the latest 15 records, 6,000 coordinate samples and 1,000 interaction events per record. Archived paths are restored as static visual records, not reintroduced as moving bodies.

The added regression tests verify that the physics, mathematics, and fusion layers are independently navigable; that the UI contains trajectory sampling and peg/disc interaction event records; that the taxonomy contains representative physics and mathematics concepts; and that fusion links are typed and explicitly distinguished from physical forces.

## Verification boundary

The automated suite exercises the local companion API and static UI architecture. On 2026-12-11 a headless Chrome run against the local companion checked the one combined view: the math line, the physics line, and the combined line were visible together, and the page had no filter buttons. The ontology stop and row R07 were active. A Brian Greene disk settled on its R11 floor (y about 579 of a 680-tall board) and the export button was visible for that selected disk. At 390×844 the three readings, the row pips, and Drop pair sat inside the screen. A later run on the same companion dropped Copernicus and Brian Greene together. Copernicus settled near y 131 (max depth 131). Brian Greene settled near y 579 (max depth 579), and his trail was the bright neon path while Copernicus stayed short and dim. After the per-tier floors were removed, a further local run dropped Copernicus (R2), Newton (R4), and Brian Greene (R11) together. All three settled on the one floor under row 11, near y 452 on a 540-tall board. Trail ends matched those positions. A resize during the fall left Copernicus moving (about y 104, then about y 410). After reload the three were archived, static, and at rest (velocity 0), while a new Maxwell disk moved. The fall rule then replaced that bottom catch. From row 2 on, a row demands math, physics, and a data receipt. A later local run dropped eight math disks and Newton. Euclidean geometry settled near y 131 on a 680-tall board, missing physics and data. Newton settled near y 131, missing math and data. Both stopped on row 2. Console errors were empty. A later local run on the open scene kept the physics boxes, the math boxes, and the fusion map visible after each lens click, on a 1440×900 window and on a 390×844 window. The selected waypoint note named R07 as a drawing stop. The claim line read `claim:math:Differential geometry` with status unbound. Euclidean geometry and Newton again settled on row 2 near y 131 of a 680-tall board. Selecting Newton showed `claim:physics:Newton` with status unbound. Console errors were empty. A later local run on the same companion checked the spotter, the row line, and the workshop. Row R07 read that it asks for a math leg, a physics leg, and a data receipt, and that no measurement is attached. The workshop boxes started unchecked. Checking math and physics left the preview missing data. Checking the data box said the viewer was claiming a receipt and the preview stated no measurement. Euclidean geometry and Newton both settled on row 2 near y 131 of a 680-tall board. The spotter named Newton as the partner that holds physics, said the pair still stops on R02 missing data, and said it does not call a model. Dismissing that suggestion cleared it. Selecting Newton explained the stop from the missing math leg and data receipt. The claim stayed unbound. At 390×844 the same lines stayed in the scrolling lab panel, the three catalogs stayed unhidden, and both disks settled on row 2. A later local run drew the color wash behind the board (z-index -1, pointer events none) and counted 2 settled disks on R02 after Euclidean geometry and Newton stopped there, near y 131 of a 680-tall board. The count line said it is not a likelihood. The spotter still named the missing data receipt. The three catalogs stayed unhidden. Console errors were empty. A later local run on the same companion panned and zoomed the view. Euclidean geometry and Newton again stopped on row 2, near y 129 of a board about 680 tall, missing the same legs as before. Zooming on Newton left both disks at that y. A click at Newton's zoomed screen position selected Newton. Dropping Newtonian mechanics on lane A selected that anchor and left the claim unbound. Clicking Differential geometry on the graph restored Differential geometry with General relativity and restated the existing uses relationship. Dragging the zoom card placed it ahead of the readings. Dragging the ring moved its turn from 0 to 0.5. The graph drew 4 edges and 8 names from the existing relationship list. The count line still said it is not a likelihood. The spotter still said it does not call a model. The three catalogs stayed unhidden at 1440×900 and at 390×844. Console errors were empty. A hidden-tab lifecycle check was not available in this headless Chrome. That run was not against the deployed Vercel origin. Matter.js 0.20.0 is served locally from the repository. Google Fonts remains an optional public-CDN enhancement with system-font fallbacks.

A later local run on the same companion checked the 0.6.0 controls with the camera page still in place. The claim badge read UNBOUND for `claim:math:Differential geometry`. The evidence line for R07 kept the three-leg demand and added the curved-spacetime question, and it said no source-backed measurement is attached. Suggesting typed bridges returned one proposal, General relativity uses Differential geometry. Inspecting it selected those two anchors and dropped no disk. Dropping the Quantum mechanics and Hilbert spaces pair wrote that one member is not in the catalog. Dropping General relativity with Differential geometry placed both disks on row 2, missing the other leg and a data receipt. Recording a prediction outcome while the board was paused left both disks at the same y and focused R07. The chat said the record does not itself change the physics fall rule. After a clear, a composer physics disk and Euclidean geometry both settled near y 129 on row 2. The catalogs stayed unhidden. The lane, graph, and ring notes stayed in place. The color wash stayed at z-index -1. Console errors were empty. That run was not against the deployed Vercel origin.

A later local run on the same companion drew faint lines from the top corners to an unclaimed mark at the center bottom. The row lines stayed level. A physics disk dropped at the left settled on row 2 near y 129, and its x moved from about 147 to about 207. A physics disk dropped at the right settled on row 2 near y 129. Across six of those right-side drops, four moved toward the center by about 42 to 59 pixels, and two finished a few pixels farther out. Euclidean geometry settled on row 2 near y 129, and its x moved from about 182 to about 198. A workshop disk carrying math, physics, and a data receipt settled on row 11 near y 569 of a board about 669 tall, and its x moved from about 252 to about 527. The unclaimed mark stayed near y 653. No disk was placed on it. Console errors were empty. That run was not against the deployed Vercel origin.


## Phase 1 / 0.7.0 local validation record

### Automated checks

- `npm test`: **86/86 passed** after the final engine, archive, responsive-layout, documentation, and test updates.
- Inline browser module extracted from `index.html` and checked with `node --check`: exit 0.
- `git diff --check`: exit 0.
- `public/index.html` remained byte-identical to the root `index.html` after each synchronized copy.

### Browser-local Phase 1 receipts

A fresh browser origin at `http://127.0.0.1:8792/` started with no stored paths and the exact status `SIMULATION — 0 active · 0 settled · 0 archived`. A fresh Einstein drop changed the exact status to `SIMULATION — 1 active · 0 settled · 0 archived`. After the drop settled, the exact status was `SIMULATION — 0 active · 1 settled · 0 archived`; the recorded stop was `Stops on R02. Missing math, data. No row is earned without the legs it demands.` The outcome card was visible, said the outcome describes this drop, and said one drop does not count as a complete theory.

Reloading that origin restored the settled record as an archived static record at velocity `(0,0)` and produced the exact status `SIMULATION — 0 active · 0 settled · 1 archived`. The archived inspector showed `ARCHIVED · VIEW ONLY` before the recorded details, kept gate row `R02`, preserved the archive timestamp, and exposed no mutation control. The row-count note said `No settled disks` while only the archived path was present, confirming archived paths are excluded from current settled counts.

A second fresh Einstein drop while that archive was visible produced the required exact mixed-state example `SIMULATION — 1 active · 0 settled · 1 archived`. After settling, the exact status was `SIMULATION — 0 active · 1 settled · 1 archived`; the archived disk remained fixed at velocity `(0,0)`, while the live Einstein settled at approximately `x=604.20, y=119.50` on R02 with missing legs `math, data`. The row-count note counted only the live settled disk: `1 settled disks. The highest count is 1 on R02.`

Archive controls were exercised in the live DOM. Clicking the keyboard-accessible archived-path button opened the read-only inspector. Clicking `Hide archived` hid archived rendering, closed the archived inspector, preserved the record count, and left the exact count `SIMULATION — 0 active · 0 settled · 1 archived`; re-enabling `Show archived paths` restored the archived inspection button without deleting the record. Inspector tab keyboard navigation moved from Path to Data with ArrowRight and to Outcome with End.

At 390×844 the document had no horizontal overflow beyond the normal viewport width. The status count, text legend, `Show archived paths`, `Hide archived`, and archived-path buttons remained visible. The mobile layout uses vertical page scrolling so the board keeps a usable height instead of compressing the status strip and board into the upper fraction of the viewport. Desktop collapse of workshop tools reduced the sidebar width from 410 px to 320 px and returned that width to the board; reopening restored 410 px. Console errors were empty after the final reload and interactions.

### Engine-boundary validation

The old `inwardBias`, `bounceKick`, `ROW_KICK`, and `travelQueue` live-motion logic is absent from the app and guide module. The travel guide module now exposes drawing geometry only and states that Matter.js owns disk motion and bounce. The live browser receipt still showed normal rigid-body fall/bounce behavior and the gate-controlled R02 stop. Resizing still scales existing positions and velocities as viewport adaptation; it is not a bounce or scoring rule.

This record was against the local companion, not the deployed Vercel origin. Matter.js and fonts are still loaded from public CDNs, so network loss can prevent the hosted board from booting even though the application itself is static.

## Scientific boundary

Matter.js 0.20.0 is the selected standard video-game physics engine and simulates disk motion and collisions with board geometry; the gate remains the stopping authority. Spectrum coordinates, category membership, and theory-to-mathematics relationships are curated visualization metadata. They are not rankings, measured physical forces, proofs of equivalence, or evidence of unification. Relationship records need citations and review before being used as research claims.
