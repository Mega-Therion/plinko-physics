# Validation record — Spectral Plinko Lab 0.6.0

## Source identity

- Requested source revision: `856d91b5eb885140ab49b8b3a88808ec5d68c959` (`master`).
- Uploaded archive size: **84,914 bytes**.
- Uploaded archive SHA-256: `d760f5262378a42d9bad6bf3e17fc4b73b24da65ba42e49d504346f40accc6a2` — verified before extraction.
- Work extends the supplied repository architecture; no source history or unrelated files were fabricated.

## Implemented in 0.6.0

- Versioned selected-disk and all-disk trajectory JSON export. Records contain initial/drop coordinates, sampled simulation-space coordinates, interaction and settlement events, collision count, missing legs, stop row/reason, and Matter.js/fixed-step metadata.
- Preserved whole-family drops and added a custom disk composer. The existing `settleRow` fall rule remains authoritative. A checked data-receipt box is explicitly a user assertion, not independent verification.
- Connected physics and mathematics catalog tabs to the theory-selection lens while retaining the combined view. Expanded the catalog with the named mathematical structures needed to resolve the four existing typed fusion relationships.
- Made fusion-map relationships actionable: each can drop its named pair, which then renders the existing dashed relationship connector in the scene.
- Added a deterministic local bridge spotter. It proposes only catalog-resolved cross-domain typed links; proposals do not merge records, change the fall rule, or establish proof.
- Added row-specific teaching questions for R01–R11. The row evidence panel explicitly reports that no source-backed experimental measurements or records are attached to this repository.
- Added claim-scoped, version-bound verification response validation keyed by `subject_id`, `claim_id`, `claim_version`, and `formal_system`, with `proof_artifact` and `proved`, `derived`, `open`, `killed`, `unbound`, `error`, and `timeout` states. No Lean/Devin verifier is connected; catalog claims remain unbound.
- Added a locally persisted prediction register with test, expected result, observed result, and outcome. A prediction can focus the row microscope only; it does not move a disk or alter physics/game rules.
- Added regression coverage for the new contracts and UI wiring.

## Automated validation

- Runtime: Node.js `v22.16.0` (satisfies declared Node `>=20`).
- `npm test`: **49 passed, 0 failed**.
- `node --check bridge.mjs`: passed.
- `node --check mcp-server.mjs`: passed.
- `node --check` on every `public/*.mjs`, `scripts/*.mjs`, and `test/*.mjs`: passed.
- Extracted inline module from `index.html` and `node --check`: passed.
- `cmp -s index.html public/index.html`: passed; preview and served page are byte-identical.
- Existing automated HTTP/API tests ran within `npm test` and passed.

## Browser and dependency boundary

- A headless Chromium smoke attempt was made against the local companion. The environment blocked browser navigation with `ERR_BLOCKED_BY_ADMINISTRATOR`; no interactive browser smoke test or console-clean claim is made.
- A deployed Vercel-origin test was not performed.
- The supplied repository has no `package-lock.json` or `node_modules`. `npm test` uses Node built-ins and passed. MCP companion dependencies declared in `package.json` must be installed with `npm install` before running the MCP server; dependency installation was not performed here.
- No production deployment or remote GitHub push was performed.

## Scientific and product boundaries

- Matter.js models disk/peg rigid-body motion. Spectrum coordinates, tier placement, taxonomy membership, and typed theory-to-mathematics relationships are curated visualization metadata—not measured physical forces, scientific rankings, proofs of equivalence, or evidence of unification.
- No measurements, experiment results, source citations, or proof artifacts were invented. The row evidence panel reports the absence of source-backed records.
- A user-entered prediction outcome is a recorded assertion until its method, data, and provenance are independently reviewed.
- The verification contract is ready for a future service integration but does not execute Lean and does not label mock output as proof.
- Ryan's game rules remain untouched; this release implements interfaces and supporting mechanics only.

## File SHA-256 manifest

Hashes cover every deliverable file except this self-referential `VALIDATION.md`. `index.html` and `public/index.html` must have identical hashes.

- `.gitignore` — `c522d90a843172af87a0d3fc240e3b6d4b5696c93a4fa51c93c540e2950b27ab`
- `CHANGELOG.md` — `4e93e2ee88e90b9b860c736edf30f5de5f3efe21a4b16c4ea3cf927997174618`
- `README.md` — `26441a180eb374ea01f48a79d437e471f065d5e6f7e0dfcc0fba08e2538fddb6`
- `bridge.mjs` — `c893104f87fc2dcf63048ea583720ea5671062291c1e9a28cd3a9bcf3e46e8aa`
- `index.html` — `d045d715b2dfbe57ff754733b843c8d5a2ea7a5e49c5b4b3febd9c763a093676`
- `mcp-server.mjs` — `10db9139ff79c26c09ea303a39a09b5265821d0a7bb89802f217d6f1954b4fae`
- `package.json` — `a866312c92403fe140644c1ee853d66c3e75d3a395735362d812a73ed3884325`
- `public/bridge-spotter.mjs` — `62770e0fd7054c815f8734427c4e76f3b1db4055a38c933de11c32e983389037`
- `public/bridge-waypoints.mjs` — `b66e8ab1eef68121353e4802cfc7cef0f550380ad36f7c47ccfc30144eec0c6e`
- `public/claim-verdicts.mjs` — `6103032c3323f424d29bde1ea19f52268c376b9083e612c490a3c08f3a4a951b`
- `public/fall-rule.mjs` — `f35ffa8ccde4df6378acc02d243586b9602da5b3567eb3997f930dfa25560785`
- `public/index.html` — `d045d715b2dfbe57ff754733b843c8d5a2ea7a5e49c5b4b3febd9c763a093676`
- `public/predictions.mjs` — `95dd366d7d6352e39c0c9c56d4f732b424a2943e83fb88446afaa6be2e2d16b6`
- `public/row-guidance.mjs` — `916dc83abf1ab5019f20d8855a31f765cd10984c6fdb6ca6954fe8b30af54e68`
- `public/seeded-rng.mjs` — `e2f47e98a2fb1456ca67d36d3c239f1a401335ee318a734db9ce840e54daa01c`
- `public/theory-bridge.mjs` — `ebedbd8864bdeeff98151f25d175eee63773222a6b31d6503c717cc6361fac80`
- `public/trail-glow.mjs` — `b12c2cc464fb836853a4186ed71bdc478852bd37dc9d92c65e15f1dca307bb68`
- `public/trajectory-export.mjs` — `1c210b8de31f1d7d2e8ca4aabfb0750102320cdc225d4266d8acf0e41dec2abe`
- `scripts/install-local.sh` — `e33bcac118b1c32c6ab2df76b51e43d1e8a412f7bb1de2134ddd2e62867cbe93`
- `scripts/print-mcp-config.mjs` — `a6a90cafccddb754aa0b5406cc64a563b2482ff78a99f71a15d76bd691f3f59e`
- `test/app-features.test.mjs` — `ac2733dec1b3875aa1a3446debf2698cbabab9294856c7588c2439f2e4db0fcb`
- `test/bridge-spotter.test.mjs` — `5594a0fa258634b95a67dc91b60acd511982d16b9d249eb280618805560fec91`
- `test/bridge-waypoints.test.mjs` — `a8364c3aa9776e66177330a552ac872b170f86788c4ce25c7962f2abd49dc0eb`
- `test/bridge.test.mjs` — `02e4a371a0b9b9d7d2c83319511f8a802b0157d9f472e1869e3e729086e9dfd7`
- `test/claim-verdicts.test.mjs` — `c9fd92d2d89e87d5419c2d9992deb0ffecb464a2114ee2157d5b81e24189d160`
- `test/fall-rule.test.mjs` — `09ef9e9b0aecf596aa716455c3b29b20f178b303fc743675be31baccd15298b0`
- `test/predictions.test.mjs` — `ae90e24d19bbd05d14c3a2030e62db9f4cc0940bc875521bac14618b7c6319c4`
- `test/prng.test.mjs` — `5f624f59ac1219b25399c26094c121fe911f5cebfb18c493816e26331b2355d4`
- `test/row-guidance.test.mjs` — `e6b4bc7ba012b6564c5c0ecf0ed49181617ada72acf294133db346b9b5b760f2`
- `test/scene-lenses.test.mjs` — `e39c3872ca0261a07165481b4600ca229accb700e66487777f238035b71ac7de`
- `test/theory-bridge.test.mjs` — `9cdae327897819497a822ed638f6ca2abee16feabcb52b2c2a5ede679037f5da`
- `test/trail-glow.test.mjs` — `0c852c89d03714518dd5389471a4f1e0bd5be005c46b7642cc3b0522885bf397`
- `test/trajectory-export.test.mjs` — `95554021d774c3d2b11e74425df6506c0d2b63930a5d1f60622d02becde2cf10`
- `test/ui-architecture.test.mjs` — `977f6d4ea34ae8f177b91746d221e6c5c059a6a88d17bdd9b77fa3e8b4209c2e`
