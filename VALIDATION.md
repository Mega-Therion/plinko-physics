# Phase 4 validation record

## Automated checks

- `node --test test/*.test.mjs`: **39/39 passed** (2026-12-11, includes the one combined view, the depth-glow curve, the three-leg fall rule, the catalog lenses, a waypoint on every peg row, and the unbound claim verdict).
- `node --check bridge.mjs`: passed.
- `node --check mcp-server.mjs`: passed.
- Inline browser module extracted from `index.html` and checked with `node --check`: passed.
- `public/index.html` is kept byte-identical to the root `index.html`.

## Added UI coverage

Browser-local trajectory snapshots are capped to the latest 15 records, 6,000 coordinate samples and 1,000 interaction events per record. Archived paths are restored as static visual records, not reintroduced as moving bodies.

The added regression tests verify that the physics, mathematics, and fusion layers are independently navigable; that the UI contains trajectory sampling and peg/disc interaction event records; that the taxonomy contains representative physics and mathematics concepts; and that fusion links are typed and explicitly distinguished from physical forces.

## Verification boundary

The automated suite exercises the local companion API and static UI architecture. On 2026-12-11 a headless Chrome run against the local companion checked the one combined view: the math line, the physics line, and the combined line were visible together, and the page had no filter buttons. The ontology stop and row R07 were active. A Brian Greene disk settled on its R11 floor (y about 579 of a 680-tall board) and the export button was visible for that selected disk. At 390×844 the three readings, the row pips, and Drop pair sat inside the screen. A later run on the same companion dropped Copernicus and Brian Greene together. Copernicus settled near y 131 (max depth 131). Brian Greene settled near y 579 (max depth 579), and his trail was the bright neon path while Copernicus stayed short and dim. After the per-tier floors were removed, a further local run dropped Copernicus (R2), Newton (R4), and Brian Greene (R11) together. All three settled on the one floor under row 11, near y 452 on a 540-tall board. Trail ends matched those positions. A resize during the fall left Copernicus moving (about y 104, then about y 410). After reload the three were archived, static, and at rest (velocity 0), while a new Maxwell disk moved. The fall rule then replaced that bottom catch. From row 2 on, a row demands math, physics, and a data receipt. A later local run dropped eight math disks and Newton. Euclidean geometry settled near y 131 on a 680-tall board, missing physics and data. Newton settled near y 131, missing math and data. Both stopped on row 2. Console errors were empty. A later local run on the open scene kept the physics boxes, the math boxes, and the fusion map visible after each lens click, on a 1440×900 window and on a 390×844 window. The selected waypoint note named R07 as a drawing stop. The claim line read `claim:math:Differential geometry` with status unbound. Euclidean geometry and Newton again settled on row 2 near y 131 of a 680-tall board. Selecting Newton showed `claim:physics:Newton` with status unbound. Console errors were empty. A hidden-tab lifecycle check was not available in this headless Chrome. That run was not against the deployed Vercel origin. Matter.js and fonts are still loaded from public CDNs.

## Scientific boundary

The Matter.js engine simulates the disks and their collisions with board geometry. Spectrum coordinates, category membership, and theory-to-mathematics relationships are curated visualization metadata. They are not rankings, measured physical forces, proofs of equivalence, or evidence of unification. Relationship records need citations and review before being used as research claims.
