# Phase 4 validation record

## Automated checks

- `node --test test/*.test.mjs`: **25/25 passed** (2026-12-11, includes the theory-bridge filter and zoom-ladder tests).
- `node --check bridge.mjs`: passed.
- `node --check mcp-server.mjs`: passed.
- Inline browser module extracted from `index.html` and checked with `node --check`: passed.
- `public/index.html` is kept byte-identical to the root `index.html`.

## Added UI coverage

Browser-local trajectory snapshots are capped to the latest 15 records, 6,000 coordinate samples and 1,000 interaction events per record. Archived paths are restored as static visual records, not reintroduced as moving bodies.

The added regression tests verify that the physics, mathematics, and fusion layers are independently navigable; that the UI contains trajectory sampling and peg/disc interaction event records; that the taxonomy contains representative physics and mathematics concepts; and that fusion links are typed and explicitly distinguished from physical forces.

## Verification boundary

The automated suite exercises the local companion API and static UI architecture. On 2026-12-11 a headless Chrome run against the local companion checked the three filters, the four zoom stops, a row microscope selection, and a disk moving from y=24. That run was not against the deployed Vercel origin. Matter.js and fonts are still loaded from public CDNs.

## Scientific boundary

The Matter.js engine simulates the disks and their collisions with board geometry. Spectrum coordinates, category membership, and theory-to-mathematics relationships are curated visualization metadata. They are not rankings, measured physical forces, proofs of equivalence, or evidence of unification. Relationship records need citations and review before being used as research claims.
