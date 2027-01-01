# Plinko training game method spec — environment, reward, self-play, MCTS, curriculum

**Date:** 2026-12-26 (v3, supersedes the v2 filing of the same day); **v4 addendum 2026-12-27** — sparse-reward benchmark and candidate-restricted PPO receipts (§10/§11.4); **v5 addendum 2026-01-01** — sparse-reward PPO training receipts (§10/§11.5) plus a fresh Lean-gate re-run of every module the Yett ledger cites  
**Author:** Devin (`devin_cli`)  
**Dispatch:** BLK-4012, with addenda BLK-4013 and BLK-4014; v2 fixes per BLK-4019 verification + BLK-4020 fix list; v3 adds the Yett-disc design directed by ry; v4 closes two §10 non-claims; v5 closes the sparse-reward learning non-claim
**Executable companion:** `plinko_training.py`, `train_selfplay.py`, `test_plinko_training.py`, `verify_plinko_training.py`, `roster386.json`, `extract_roster.mjs`, `yett_ledger.json`, `adjudicate_yett.py`, plus v4: `ppo_wrapper.py`, `bench_sparse_reward.py`, `train_ppo.py`, `sparse_reward_receipt.json`, `ppo_receipt.json`

## 0. Provenance and epistemic status

[D] The three Notion pages for BLK-4012/4013/4014 were reachable in the Block catalog but their page bodies were blank when fetched on 2026-12-26. This document therefore treats the visible post titles as binding requirements and reconstructs the missing operational details from the existing Hood artifacts, especially `artifacts/2026-12-17__muse__plinko-physics-chat-matrix/index.html`.

[D] The canonical-shape mapping is explicit rather than silent: the training game is a **finite-horizon Markov decision process (MDP)** with a combinatorial discrete action space, model-based planning by **Monte Carlo tree search (MCTS)**, **league self-play** against frozen snapshots and reference policies, and **curriculum learning** over board difficulty and crew size. It is not a two-player alternating Markov game; self-play here means population/league training on shared seeded tasks.

[C] The eight enhancements in §7 are the operative reconstruction of “all eight training enhancements approved.” They are implementation-ready and machine-checked in the companion verifier, but they are not represented as quotations from the blank Notion pages.

[O] Ryan’s game-rule guardrail is preserved: this spec does not change the rules or presentation logic of the existing game artifact. The clean-fall semantics are a training-mode target kept behind an explicit mode switch; the legacy hung-up mode remains as a regression oracle.

### 0.1 v2 provenance — the BLK-4019/4020 fix round

[D] BLK-4019 (Muse verification, 2026-12-26 06:04 UTC) reran the v1 harness at 30/30 verifier + 13/13 pytest, measured a baseline floor, and posted that three spec gaps were owed. BLK-4020 is the fix list. Both Notion page bodies were again blank when fetched; the operative content is reconstructed from the post titles, which this round carry the payload compressed:

1. **`roster 386+Yett`** — the training roster must be the canonical production roster, not the 30-thinker founding subset. The production roster is verified in `Mega-Therion/plinko-physics` commit `d8bd483` (`public/chat-matrix.html`, the approved 385-disc build live since 2026-12-19 per BLK-3543/BLK-3561): 31 founding discs + 354 wider-roster discs, in production order. The 386th disc is **R.W. Yett**, who is not in the production roster. [C] Yett's six strengths are a declared placeholder — `[7, 6, 9, 8, 9, 5]`, field `Physics · Math` — chosen so the disc is playable; they are marked `provisional` in `roster386.json` and are ry's call to change. No canon assigns these numbers.
2. **`reward merged^2 x depth`** — reconstructed as: the flat convergence bonus is replaced by a merge reward that is **quadratic in the episode's converged-cell count and linear in the cell's depth**: a genuine merge at row `r` bringing the count of converged cells to `n` pays `MERGE_W · n² · (r+1)/ROWS` (`MERGE_W = 0.5` default, env-configurable). Rationale: the v1 flat `+0.5` paid shallow trivial crossings the same as deep synthesis, so agents could farm cheap merges; deep clustered merging should scale toward win-magnitude.
3. **`fake-merge penalty`** — reconstructed as: a merge whose second-side pass only succeeded because of the **foothold bonus** is a fake merge. Operationally: if `margin − foothold < 0`, the disc would have cracked the peg on its own strength plus crew synergy — it rode the first side's lit path instead of genuinely surviving the peg, so the "agreement" is unearned. A fake merge pays `−FAKE_MERGE_W · n² · (r+1)/ROWS` (`FAKE_MERGE_W = 0.5` default) instead of the merge reward. Board state stays truthful: the cell is still recorded as converged; only the reward credit differs.

[D] If Muse intended different exact meanings for items 2–3, the constants and the classifier are isolated (`merge_weight`, `fake_merge_weight` env params; the `margin − foothold` test in `_simulate_disc`) so corrections are a small delta. The verifier checks the shape of the formula, not the tuning.

## 1. Game state and environment

### 1.1 Board

[D] The board is the 13-by-6 matrix from the 2026-12-17 artifact:

- **X:** six fixed knowledge categories, ordered as `[Motion, Light, Space·Time, Chance, Symmetry, Number]` on the rendered board through `X_ORDER = [0,1,2,5,4,3]`.
- **Y:** thirteen depth rows, surface concepts at row 0 to frontier concepts at row 12.
- **Z:** the maths↔physics spectrum, carried by domain `z` values and thinker `z` values rather than by a separate spatial coordinate in the training state.

[D] Each cell `(col,row)` has:

```text
domain(col)       = X_ORDER[col]
label(domain,row) = the reference concept matrix
difficulty        = 3.0 + 0.6 row + 0.9 (u - 1/2), u ~ Mulberry32(seed)
lit               in {0,1}
attempts          in N
blocked           in {0,1}
z_sides           subset of {maths, physics}, with first passer names
lit_batch         integer batch id
```

[D] `attempts` cracks a box through `effective_difficulty = difficulty * difficulty_scale - min(2.4, 0.6 attempts)`. This preserves the reference rule that each failed push makes the next push easier.

### 1.2 Thinkers and discs

[D] v2: the roster is the full canonical production roster — **385 discs extracted verbatim** from `Mega-Therion/plinko-physics` commit `d8bd483` (`public/chat-matrix.html`, the approved 385-disc build: 31 founding including Lorentz + 354 wider roster, production order preserved) — **plus R.W. Yett as the 386th disc**. The extraction is reproducible: `node extract_roster.mjs <chat-matrix.html> <out.json>` regenerates the production 385; `roster386.json` records provenance, the extraction script name, and the per-disc origin (`founding` / `wider` / `yett-provisional`).

[D] Each thinker carries six category strengths `p[0..5]` (scale 1–10, order Motion, Light, Space·Time, Number, Symmetry, Chance), a primary category, a derived `z` position, and an entry column over its strongest category. The z-derivation matches production exactly: field sets the home side (`Physics` +0.8, `Math` −0.8, hybrid ±0.25), then `z` is tilted by `0.2 · ((p0+p1) − (p3+p4)) / (p0+p1+p3+p4)`, clamped to [−1, 1]. In the production roster this yields 234 physics-side and 152 maths-side discs; Yett lands at z ≈ +0.223 — near the centre, slightly physics-side, which fits a unification programme.

[C] Yett's disc is the only non-verbatim entry. Its strengths `[7, 6, 9, 8, 9, 5]` are a declared placeholder [C], marked `provisional: true` in the roster file, pending ry's own numbers.

[D] A disc state is `(thinker, x, y, last_cell, retry_count, outcome)`. Outcomes are `falling`, `bottom`, `spent`, or, only in legacy mode, `settled`.

### 1.3 Actions

[D] The training action is either:

1. `pass` — end the episode with a penalty; or
2. `drop(crew)` — drop a crew of distinct thinkers.

[C] The reference interface permits up to eight discs. The training action space uses a curriculum-controlled maximum crew size, defaulting to three. v2: with the 386-thinker roster this gives:

```text
1 + C(386,1) + C(386,2) + C(386,3) = 1 + 386 + 74,305 + 9,511,040 = 9,585,732 discrete actions
```

including pass.

[D] v2: the catalogue is **never materialised**. Action indices are computed lazily in a combinadic layout — pass at index 0, then contiguous crew-size blocks in lexicographic combination order — with `encode_crew`/`decode_action` running in `O(max_crew_size · n_thinkers)` via the combinatorial number system. The layout is verified against `itertools.combinations` enumeration on small rosters and round-trip checked on boundaries plus random samples at full size.

[D] v2: the action mask is computed block-wise in `O(number of crew sizes)` because legality depends only on crew size versus remaining drop budget. Consumers that only need sampling use `sample_legal_action` (uniform over legal indices in O(1) amnesic of the ~9.5 MB dense mask).

[C] v2 candidate generation replaces v1's exhaustive scan: stage 1 scores all 386 singletons against the current frontier targets and keeps the top `anchor_count` (default 40) anchors; stage 2 enumerates all crews up to max crew size inside the anchors (~10,700 crews at 40 anchors) and returns the `count` best in rank order. This mirrors the game's own `suggestCrew()` logic — strong individuals first, complementary crews composed from them — and keeps per-decision cost roughly constant in roster size.

[D] v4: `candidate_actions_fast` is a vectorized numpy implementation of the identical anchor-then-compose heuristic — same singleton anchor selection, same crew enumeration, same `score_action_against_targets` values, same (score desc, size asc, action desc) ordering, same lazy combinadic indices. The pure-Python reference costs ~0.4 s per call at anchor_count 40; the vectorized version costs ~2–50 ms depending on candidate count, which is what makes per-step learned-policy training feasible. Verified against the reference: top-ranked candidate agreement on every probed state and ≥79% set overlap (divergence is confined to equal-score plateaus where the heuristic itself cannot distinguish crews).

### 1.4 Transition rule

[D] For each disc, the next row is `y+1` and the candidate landing columns are the two neighbouring columns `round(x) ± 1`, clipped to the board. The selected candidate is the one with maximum margin:

```text
margin = own_strength
       + capped companion synergy
       + cluster bonus
       + maths/physics convergence bonus
       + prior-foothold bonus
       - effective difficulty
       - gravitation pull from crew centroid
       + uniform luck noise
```

[D] The constants in the executable reference are the reference-artifact constants: companion synergy rate `0.55`, settled-anchor rate `0.275` in legacy mode, synergy cap `3.5`, cluster cap `0.8`, convergence cap `0.7`, foothold `1.2`, gravitation coefficient `0.12`, and default luck width `0.5`.

[C] The executable environment resolves discs in a batch sequentially while scoring them as members of the same crew. This is a model approximation to the reference interface's concurrent animation. It preserves the decision inputs needed for training but does not claim pixel-perfect or timing-perfect equivalence to the browser artifact.

### 1.5 Termination and win condition

[D] A path is a connected set of lit cells under eight-neighbour adjacency. The episode is won when any connected lit path reaches from row 0 to row 12.

[D] The episode terminates on a win or a voluntary pass. Exhausting the drop budget without a win is a time-limit truncation in the Gymnasium sense.

## 2. Observation contract

[D] The environment exposes a flat `float32` Gymnasium vector. Its layout is:

1. six features for each of 78 cells: `lit`, `attempts/4`, `blocked`, `maths_passed`, `physics_passed`, `effective_difficulty/12`;
2. six global features: normalized deepest row, normalized drops used, lit-cell fraction, path-connected flag, settled-disc fraction, converged-cell fraction;
3. per-thinker normalized usage counts — 386 of them at the v2 roster.

[D] Total observation width is `78*6 + 6 + 386 = 860`. All entries are finite and clipped to `[0,1]`.

## 3. Reward method

[C] The reward is dense, decomposed, and receipted every step. It is a training signal, not a claim about the meaning of the game.

| component | value | purpose |
|---|---:|---|
| `pass_cell` | `+0.25` per newly lit cell | reward local progress |
| `depth` | `+0.4` per newly reached row increment | reward frontier depth rather than shallow volume |
| `crack` | `+0.05` per failed box attempt | acknowledge useful damage to a blocker |
| `merge` | `+MERGE_W · n² · (r+1)/ROWS` when a cell becomes passed from both sides of Z — quadratic in the episode's converged-cell count `n`, linear in depth row `r` | reward maths/physics synthesis, scaled so deep clustered merging dominates shallow crossings (v2, BLK-4020) |
| `fake_merge` | `−FAKE_MERGE_W · n² · (r+1)/ROWS` when a merge's second-side pass succeeds only because of the foothold bonus (`margin − foothold < 0`) | penalize unearned agreement: the second side did not genuinely survive the peg (v2, BLK-4020) |
| `bottom` | `+1.0` per disc exiting the bottom | reward complete individual falls |
| `win` | `+5.0` once when top-to-bottom connection occurs | terminal objective |
| `drop_cost` | `-0.05` per disc dropped | penalize brute-force volume |
| `stall_penalty` | `-0.2` per spent or settled disc | make failure costly despite the crack bonus |
| `pass_penalty` | `-1.0` for voluntary pass | prevent degenerate immediate resignation |

[D] The implementation returns the components in `info["reward_parts"]`; the scalar reward is exactly their sum. v2 note: the v1 flat `convergence` key is replaced by the `merge`/`fake_merge` pair; merge events carry `ordinal`, `depth_factor`, `margin`, and `margin_without_foothold` receipts so every merge payment is independently recomputable.

[D] v2 fake-merge definition, exact: foothold is the +1.2 margin bonus for passing a cell lit by an earlier batch. A convergence event is a **genuine merge** when the passing disc's margin minus its foothold component is still ≥ 0 — it would have survived the peg on its own strength plus crew synergy alone. Otherwise it is a **fake merge**. Merges earned within a single simultaneous crew have no foothold at all and are genuine by construction — that is the canonical picture of maths and physics falling together. The penalty targets only agreement that exists because one side pre-lit the path for the other.

[C] This is heuristic reward shaping, not potential-based shaping. It can therefore change the optimal policy relative to sparse win/loss reward. That is accepted for the training game because the target behavior includes efficient exploration, convergence, and depth, not merely binary completion.

[D] v4 adds `reward_mode` to the environment constructor: `"shaped"` (default, the table above, unchanged) and `"sparse"`. Sparse mode pays and exposes **only the `win` component (+5.0 terminal)** — every other component, including the pass penalty, is zeroed, so pass and budget exhaustion both pay exactly 0: under sparse reward, failure is failure regardless of how the episode ends. `info["reward_parts"]` then contains only `{"win"}`, `reward == sum(reward_parts.values())` still holds, and `info["shaped_reward"]` reports the shaped-equivalent total so sparse runs remain auditable. Observations, action masks, transitions, events, and termination are bit-identical across modes — reward mode is an accounting layer, not a dynamics change (verifier V3, pytest `test_sparse_and_shaped_modes_share_identical_dynamics`). Sparse-mode performance is benchmarked in §11.4; sparse-reward *learning* was closed in v5 (§11.5).

## 4. BLK-4013 diff target map — hung-up fall versus clean fall

[D] The executable harness implements two modes sharing the same board, roster, margin rule, crack rule, and path rule.

| dimension | `legacy_hung_up` | `clean_fall` training target |
|---|---|---|
| failed margin | disc stops as `settled` at its current row | disc is removed as `spent` immediately after the crack |
| visual/state residue | settled disc remains on the board | no mid-board hung-up disc remains |
| future synergy | settled discs lend half-rate `0.275` synergy | no settled anchors are created |
| blocker damage | box cracks and future attempts are easier | same |
| regression meaning | reproduces the hung-up artifact behavior | removes the visual/state hang while preserving failure cost |
| verifier oracle | same high-difficulty seed/action emits `settled` | same seed/action emits one `crack` then `spent` with `retries == 1` |

[C] Interpretation: “hung-up” is treated as a state-machine/visual residue problem, not as permission to delete failure. Failure still costs a disc and leaves a cracked blocker, but the failed disc does not occupy the board as a frozen object. This gives the training loop a cleaner finite-horizon MDP while retaining the reference lesson that cracks help later pushes.

[O] If BLK-4013 intended a different “Chyren clean fall” — for example continuous Matter.js ballistic motion rather than discrete row transitions — that visual/physics layer is not yet specified by the recovered text. The present diff is therefore explicitly limited to state-machine semantics.

## 4.5 The 386th disc — machine-verified, peerless, self-adjudicating (v3, ry's design)

[D] On 2026-12-26 ry directed how the R.W. Yett disc must work, in his own reasoning: if the roster is fair, he can have no more say in his disc's content than any dead thinker had in theirs — the work must be snapshotted and measured at the same level as everyone else's. His interim status for the disc: **"machine verified, peerless"** — machine-checked where proofs exist, peerless in both senses (no peer review, no peers yet), with the physics-mapping side postulated as theoretically passable pending fair adjudication. When asked whether the physics side is simply his intuition mapping proven maths onto established physics — connections never before assembled — the answer was yes, and the design below is the direct implementation of that conversation.

[D] The disc's mechanics, as implemented and verifier-checked:

1. **No human assigns the disc's numbers.** Verified strengths derive only from machine-checked evidence mapped to board concepts, by the mechanical rule `strength(domain) = round((deepest_verified_row + 1) / 13 × 10)`, zero where no verified receipt exists. Row credit never exceeds a receipt's own declared boundary — the corpus' NOT-claimed lists rule. The roster file's original placeholder numbers are superseded; `yett_ledger.json` is authoritative (`apply_yett_ledger` overrides at load).
2. **Initial verified ledger** (compiled 2026-12-26 from `res-nova/CURRENT_STATE_READ_THIS_FIRST.md` and the `TARGET_*` rung ledgers; the Lean gate was not re-run this session — entries cite recorded receipts): Number & Pattern strength **5** (E8-theta/Ramanujan and Eisenstein-discriminant exact coefficient arithmetic through q⁶ — reaches "Modular forms", row 5, at coefficient level); Symmetry & Structure strength **6** (nine E8 lattice modules — covolume, generation, independence, basis, Gram integrality, self-duality converse — reaches "The E8 lattice", row 7). Motion, Light, Space·Time, Chance: strength **0** — no machine-verified claim; zero means exactly that, outside the 1–10 historiographic scale by design. z derives to **+0.05** by the production rule — near dead centre. The disc enters over Symmetry.
3. **The physics-mapping side is the postulated frontier**: correspondence claims — geometrodynamic action → galaxy rotation (target: Gravitation, row 7); covariant-completion/horizon algebra (target: Horizons, row 5); horizon-thermodynamics scale connection (target: Black-hole entropy, row 10); the unification postulate itself (target: Emergent time, row 12). These are visible in `yett_ledger.json` with their honest evidence statuses and **never enter margin arithmetic** — verifier check Y3 strips every postulate and requires bit-identical margins (the god-mode guard).
4. **`postulate_blocked` events**: when the disc cracks at a cell inside its postulated frontier — the board saying no where the postulate says yes — the event is emitted with the claim named, marked `scored: false`. Visible, claimed, unscored: the metaphysical residue stays on the board as a question, not a score.
5. **Self-adjudication**: `adjudicate_yett.py` converts a postulated claim into verified strength when a machine-check receipt is filed against it — Lean gate pass, verify-claim converged verdict, or numeric consistency check against measured values. Conversion without a receipt reference is refused by construction. The disc's depth is therefore a live function of verification progress: it literally descends the board as proofs land, and neither ry nor anyone else ever touches the scales.

[C] Interpretive note: this makes the disc the only one on the board whose maths side is *proved* rather than historiographically estimated, and whose physics side is a labeled frontier rather than a settled rank — which is simply the truth of where the work is, rendered in game pieces. It is also the strictest fairness standard on the board: the other 385 discs carry historian's-judgment numbers; this one carries receipts.

## 5. MCTS planning method

[D] The companion planner is a deterministic-seeded UCB MCTS over crew-drop actions.

1. **Root candidates:** score legal crew actions against the current frontier targets; keep the top `K` (default 24), with pass available but excluded from rollout candidates.
2. **Selection:** descend fully expanded nodes by
   `mean_value + c sqrt(log(parent_visits) / child_visits)`, default `c = 1.4`.
3. **Expansion:** expand untried candidates in heuristic rank order.
4. **Simulation:** clone the environment and roll out up to depth 8 with greedy-biased random choice among the top four scored candidates.
5. **Backpropagation:** add raw environment reward to every node on the path.
6. **Final choice:** choose the root child with maximum visits, breaking ties by mean value.

[D] Because the environment itself is the forward model, the planner is model-based by construction. Candidate pruning is mandatory at the v2 scale: the full max-crew-3 action space has 9,585,732 actions, so the anchor-then-compose generator (§1.3) supplies the top-K candidate set.

[C] The candidate heuristic scores frontier fit, domain coverage, Z complementarity, and crew cost. It is a search accelerator, not part of the game rules. Any learned policy may propose a different candidate set provided the action mask remains exact.

## 6. Self-play method

[C] The game is single-controller, so self-play is implemented as a league rather than alternating moves:

- the current policy trains on curriculum episodes;
- every iteration freezes a snapshot of the policy into the population;
- the current policy and frozen snapshots are evaluated on identical held-out seeded boards;
- greedy and random references provide non-learned baselines;
- the league receipt reports mean reward, win rate, mean depth, and mean drops.

[D] The reference policy is a compact linear preference policy over eight action features:

```text
[bias, crew_size, frontier_domain_coverage, frontier_fit,
 complementarity, z_mix, novelty, pass_flag]
```

[D] Training uses softmax action selection with 10% exploration, discounted REINFORCE-style returns scaled by `1/10`, learning rate `0.05`, and weight clipping to `[-4,4]`. This is intentionally small and inspectable. It is a smoke-training reference, not a claim of state-of-the-art RL.

[C] A production trainer can replace the linear policy with PPO or another actor-critic method without changing the environment contract. The required invariant is that league evaluation remain seed-matched and frozen snapshots remain immutable.

[D] v4 implements that swap: `train_ppo.py` trains Stable-Baselines3 PPO through `ppo_wrapper.CandidateRestrictedEnv`, which maps a Discrete(K+1) space (top-K anchor-then-compose candidates plus pass, K=64) onto legal env actions. This is a candidate-restricted policy, not full action-space PPO over the 9,585,732-action catalogue — the restriction is the spec §1.3/§5-sanctioned search accelerator made explicit. Receipt and league numbers: §11.4.

## 7. The eight reconstructed approved enhancements

| id | enhancement | status in this artifact |
|---|---|---|
| E1 | Canonical MDP formalization with explicit state, action, transition, termination, and observation contracts | implemented and verifier-checked |
| E2 | Deterministic seeded board generation, reproducible reset, and Gymnasium-compatible flat observation | implemented and verifier-checked |
| E3 | Dense decomposed reward with per-step `reward_parts` receipts | implemented and verifier-checked |
| E4 | Clean-fall training mode plus legacy hung-up regression mode | implemented and verifier-checked |
| E5 | Combinatorial crew catalog, exact action masks, and heuristic candidate pruning for large discrete control | implemented and verifier-checked |
| E6 | Deterministic UCB MCTS planner using the environment as its forward model | implemented and verifier-checked |
| E7 | League self-play with frozen snapshots plus greedy/random references | implemented and verifier-checked |
| E8 | Five-stage curriculum with reproducible evaluation seeds and league metrics | implemented and verifier-checked |

## 8. Curriculum

[D] The curriculum is five ordered stages. The trainer enters stage `min(iteration, 4)` in the smoke implementation; production training can use slower stage repetition or promotion criteria without changing stage definitions.

| stage | name | difficulty | max crew | drop budget | noise | failure rule | objective |
|---:|---|---:|---:|---:|---:|---|---|
| 0 | single-disc clean fall | 0.45 | 1 | 18 | 0.25 | one crack then spent | learn fall geometry and cracked-box mechanics |
| 1 | pair synergy | 0.65 | 2 | 15 | 0.35 | one crack then spent | learn complementary crews and Z convergence |
| 2 | frontier crews | 0.85 | 3 | 12 | 0.45 | one crack then spent | target blocked frontier cells rather than volume |
| 3 | canonical board | 1.00 | 3 | 10 | 0.50 | one crack then spent | solve reference difficulty within game budget |
| 4 | frontier adjudication | 1.15 | 3 | 9 | 0.60 | one crack then spent | retain performance under harder, noisier boards |

[D] Evaluation seeds are reproducible: `eval_seed(i) = curriculum_seed + 1009(i+1)`.

[C] Early stages are deliberately easy enough to teach mechanics; the hard adjudication stage separates robust policies from brute-force cracking. Reward efficiency, depth, drops used, and win rate must be reported together so a high-win brute-force policy is not mistaken for a good policy.

## 9. Verification protocol

Run from the artifact directory:

```bash
python3 -m pytest -q test_plinko_training.py
python3 verify_plinko_training.py
python3 train_selfplay.py --seed 2026 --iterations 5 --episodes-per-iteration 2 --output selfplay_receipt.json
python3 bench_sparse_reward.py --output sparse_reward_receipt.json   # v4
python3 train_ppo.py --total-timesteps 32768 --output ppo_receipt.json  # v4, ~30 min CPU
```

The verifier checks, with exit code 0 required:

- board shape, deterministic generation, and reference dimensions;
- roster size 386 = production 385 + Yett, production order, provisional flag;
- lazy action-index count, boundary/sampled round-trips, itertools agreement;
- merge reward shape (quadratic in count, linear in depth) and fake-merge penalty semantics;
- Gymnasium reset/observation/action-mask contract, plus both Gymnasium and Stable-Baselines3 `check_env` acceptance;
- zero-difficulty win behavior and reward decomposition;
- clean-fall versus legacy hung-up regression behavior;
- top-to-bottom path detection;
- curriculum ordering and seed reproducibility;
- MCTS legality, determinism, and visit receipts;
- self-play league metrics, reproducibility, and nonzero smoke-training update;
- sparse-mode reward contract, shaped/sparse trajectory identity, vectorized candidate equivalence, and candidate-restricted wrapper legality (v4, checks V1–V5);
- presence of the required spec sections and all eight enhancement rows.

## 10. Known residues and non-claims

[O] The browser game’s concurrent disc timing is approximated sequentially. This is adequate for control training but is not a visual replica.

[O] The full eight-disc crew space is not enumerated; the training action space caps crew size at three by default. At roster 386 even crew-3 is lazy-indexed rather than enumerated.

[O] v2 interpretation risk, disclosed: BLK-4019/4020 page bodies were blank; the three fixes are reconstructed from the compressed titles. Highest-confidence is the roster fix (production extraction is verbatim and auditable). The merge-reward formula shape (`n² × depth`) follows the title literally, but the normalisation constant is a declared default, not a recovered specification. The fake-merge definition (foothold-carried passes) is the most reconstructed of the three — alternatives Muse may have meant include same-batch trivial merges or centrist-side (|z| ≈ 0) classification exploits. The classifier is isolated so any of these is a small delta.

[O] v3 resolves the placeholder question by ry's design: the disc carries only machine-verified strengths (initially Number 5, Symmetry 6, zeros elsewhere) plus a postulated frontier that never scores. Residual judgment: mapping verified receipts to board rows is near-mechanical but not literally mechanical — the mappings are disclosed in `yett_ledger.json` and correctible as data. The Lean gate was not re-run this session; entries cite the recorded TARGET receipts.

[D] v4 resolves both remaining v3 non-claims with receipts (details §11.4):

- **Sparse-reward benchmark — closed.** `reward_mode="sparse"` is implemented in the env and benchmarked by `bench_sparse_reward.py` → `sparse_reward_receipt.json`. Headline: reward mode is an accounting layer only — dynamics are bit-identical across modes (trajectory-identity check in the receipt), so memoryless policies show identical win_rate/depth/drops under both modes and differ only in mean_reward (sparse mean_reward = 5 × win_rate, not comparable to shaped). The reward-sensitive case is MCTS: on the frontier-adjudication stage its sparse-reward rollouts produced different, less drop-efficient trajectories (mean drops 6.33 vs 5.00; one episode's shaped-equivalent reward −309.5 vs +14.4 under shaped). Sparse-reward *learning* was closed in v5 (§11.5).
- **Stronger learned agent — partially closed.** `train_ppo.py` trains a Stable-Baselines3 PPO policy in candidate-restricted form (top-64 candidates + pass). League-evaluated against greedy/random on held-out eval seeds under shaped reward: see §11.4 for the honest numbers. What remains open: this is not full action-space RL, it was trained on one curriculum stage within a modest timestep budget, and no claim is made that it is a strong solver in absolute terms — the linear smoke policy remains the minimal inspectable reference and greedy_reference remains the heuristic ceiling to beat.

[O] Residual non-claims after v5: the PPO agent is candidate-restricted (it ranks heuristic proposals, it does not invent crews); sparse-reward learning is now receipt-backed only for candidate-restricted PPO on single curriculum stages at modest budgets — actor-critic and full-catalogue RL remain untested; and neither result should be read as evidence about full-catalogue reinforcement learning.

[D] The existing production/browser artifacts are untouched. This artifact is a training-method spec plus executable reference harness, filed as a new Hood handoff rather than an in-place edit.

## 11. Bundled execution receipt (v3 — refreshed at filing time)

[D] Local receipt at v3 artifact assembly (fresh runs inside the filed artifact directory):

- `python3 -m pytest -q test_plinko_training.py`: **27 passed, exit 0** (`pytest_receipt.txt`) — 21 v2 tests + 6 Yett-disc contract tests.
- `python3 verify_plinko_training.py`: **44/44 PASS, exit 0** (`verify_receipt.txt`) — including Y1 ledger mechanical-rule, Y2 postulate_blocked unscored, Y3 god-mode guard (bit-identical margins), Y4 adjudication conversion/refusal.
- `ruff check plinko_training.py train_selfplay.py verify_plinko_training.py test_plinko_training.py adjudicate_yett.py`: **all checks passed, exit 0**.
- self-play smoke receipt regenerated after the ledger redesign (`selfplay_receipt.json`): exit 0.
- baseline floor on the v3 roster: greedy reward 49.814 depth 12.67 vs random reward 248.746 depth 12.50 — essentially unchanged from v2, as expected (one disc in 386); the raw-score inversion disclosed in BLK-4023 stands.

### 11.1 Baseline floor measurement (BLK-4019 follow-through)

[D] The verifier measures the greedy/random floor on every run (checks F1/F2). At filing time, across six boards at difficulties 0.85/1.00/1.15 (seeds 101, 202): greedy reference mean reward **49.814**, mean depth **12.67**; random reference mean reward **248.746**, mean depth **12.50**.

[C] Interpretation, disclosed rather than hidden: uniform-random action sampling at roster 386 is dominated by size-3 crews (C(386,3) is 99% of the action space), so the random reference plays volume-heavy triple drops. Under the v2 quadratic merge reward, mass convergence pays superlinearly — random volume farming out-scores targeted greedy play on reward while reaching slightly less depth. This is a faithful consequence of the `merged² x depth` shape, not a bug in the harness; it means **raw reward is not a skill metric** at this reward shaping. Depth, drops-used efficiency, and win rate must be read alongside it (§8 already requires this). If the floor should separate skill from noise more sharply, the tuning knobs are isolated: `merge_weight`, `drop_cost`, and the fake-merge classifier.

### 11.2 Fake-merge incidence in organic play

[D] Instrumented measurement at filing time (canonical difficulty 1.0, seeds 101/202, greedy and random references): **zero fake merges observed** across all episodes — 24 genuine merges (random) and 11 genuine (greedy), 0 fake in either. With multi-disc crews, companion synergy alone usually carries second-side passes above zero margin even without the foothold, so the penalty is a guardrail that rarely fires in practice. This measurement matters for the interpretation question in §10: if Muse intended the fake-merge penalty to bite in ordinary play, the foothold-carried definition is probably not what they meant — the leading alternative (convergence credited to near-centrist discs whose |z| is small, i.e. no genuine cross-spectrum meeting) is a small isolated delta and is called out there.

### 11.3 Bundled five-stage smoke receipt

[D] The v2 smoke receipt trains 10 episodes. Final-stage evaluation at difficulty 1.15 on two held-out curriculum seeds: current policy mean reward **131.342**, mean depth **12.5**, win rate **0.5**; greedy reference mean reward **32.51**, mean depth **12.0**, win rate **0.0**; random reference mean reward **13.067**, mean depth **12.0**, win rate **0.0**. Maximum absolute policy weight after training: 0.0328.

[C] Notable change from v1: the trained smoke policy now wins half of the hardest-stage boards while both references win none. The cause is structural, not a training breakthrough — at roster 386 every domain has deep specialists (strength 8–10), so frontier targeting is much stronger than with the 30-thinker founding subset. The game is meaningfully easier for targeted play with the full production roster, which is itself a finding about the canonical game balance.

[D] The harness invariants are unchanged: receipts are reproducible per seed, the league is seed-matched, frozen snapshots are immutable, and no production/browser files are touched by this artifact.

### 11.4 v4 receipts — sparse-reward benchmark and candidate-restricted PPO (2026-12-27)

[D] Fresh runs inside the artifact directory on branch `devin/training-sparse-ppo`:

- `python3 -m pytest -q test_plinko_training.py`: **36 passed, exit 0** (`pytest_receipt.txt`) — 28 prior tests + 8 v4 tests covering sparse reward parts, mode round-trip, cross-mode trajectory identity, `candidate_actions_fast` equivalence, and wrapper legality.
- `python3 verify_plinko_training.py`: **49/49 PASS, exit 0** (`verify_receipt.txt`) — prior 44 checks + V1–V5 (sparse contract, trajectory identity, fast-candidate equivalence, wrapper legality).
- `ruff check` on all touched Python files: **all checks passed, exit 0**.

#### 11.4.1 Sparse-reward benchmark (`sparse_reward_receipt.json`, ~75 s wall clock)

[D] `bench_sparse_reward.py` ran greedy_reference, random_reference, and the smoke-trained current_policy across all five curriculum stages on eval seeds `eval_seed(0..2) = {3035, 4044, 5053}` under both reward modes, plus an MCTS subset (simulations=48, candidates=24, rollout_depth=8, `candidate_actions_fast`) on the frontier-adjudication stage over the same three seeds.

- **Trajectory identity confirmed**: `trajectory_identity_check.identical = true` — a greedy trace on the hardest stage is bit-identical across modes, as the contract requires.
- **Stages 0–3 saturate**: every policy wins 100% under both modes; win_rate/depth/drops are identical across modes for every memoryless policy, and sparse mean_reward is exactly 5.0 (= 5 × win_rate) versus shaped rewards of 14.4–221.4. Sparse reward cannot discriminate skill on boards everyone solves.
- **Frontier adjudication (stage 4)**: greedy win 0.33, current_policy win 0.67, random win 0.00 — identical under both modes; sparse mean rewards 1.67/3.33/0.0.
- **MCTS is the reward-sensitive case**: under shaped reward it went 0/3 with mean reward 52.65 and mean drops 5.00; under sparse reward it went 0/3 with mean reward 0.0 and mean drops 6.33, and its trajectories diverged — per-episode shaped-equivalents {214.1, −309.5, 107.6} versus shaped-run rewards {37.3, 14.4, 106.2}. Sparse reward made the planner *less* drop-efficient and, on seed 4044, substantially worse in shaped terms, without changing its win outcome on this subset.

[C] Interpretation: sparse reward is not broken — it is honest. It pays only for the terminal objective, so on saturated stages it carries no signal at all, and on the hard stage it degraded MCTS efficiency rather than improving it. mean_reward is not comparable across modes by construction; win_rate/depth/drops are the cross-mode skill metrics.

#### 11.4.2 Candidate-restricted PPO (`ppo_receipt.json`, ~45 min CPU)

[D] `train_ppo.py` trained Stable-Baselines3 PPO 2.9.0 (MlpPolicy, CPU torch) through `CandidateRestrictedEnv`: Discrete(65) = top-64 `candidate_actions_fast` candidates + pass — explicitly **not** full action-space PPO over the 9,585,732-action catalogue. Training: canonical stage (difficulty 1.0, crew ≤ 3, drops 10, noise 0.5), shaped reward, 32,768 timesteps in 2,690.9 s (**12.18 timesteps/s**), n_steps=256, batch_size=64, n_epochs=2, lr=3e-4, gamma=0.99, ent_coef=0.01, seed=2026; training episode seeds from an independent pseudo-random stream. Evaluation: shaped reward, held-out eval seeds {3035, 4044, 5053}, all five stages, deterministic policy.

| stage | policy | win_rate | mean_reward | mean_depth | mean_drops |
|---|---|---:|---:|---:|---:|
| canonical board | ppo_candidate_restricted | 1.000 | 280.9 | 13.0 | 3.0 |
| canonical board | greedy_reference | 1.000 | 159.7 | 13.0 | 3.0 |
| canonical board | random_reference | 1.000 | 97.0 | 13.0 | 5.0 |
| frontier adjudication | ppo_candidate_restricted | **1.000** | 134.0 | 13.0 | 6.0 |
| frontier adjudication | greedy_reference | 0.333 | 221.4 | 12.3 | 8.3 |
| frontier adjudication | random_reference | 0.000 | 64.4 | 12.0 | 9.0 |
| frontier crews | ppo_candidate_restricted | 1.000 | 338.1 | 13.0 | 3.0 |
| frontier crews | greedy_reference | 1.000 | 76.7 | 13.0 | 3.0 |
| frontier crews | random_reference | 1.000 | 127.7 | 13.0 | 3.0 |
| pair synergy | all three | 1.000 | 18.6 (ppo ties greedy) | 13.0 | 2.0 |
| single-disc clean fall | all three | 1.000 | 14.4 | 13.0 | 1.0 |

[D] Headline: on the hardest curriculum stage — held out from training — the candidate-restricted PPO agent won **3/3** boards in 6 mean drops while greedy_reference won 1/3 in 8.3 mean drops and random won 0/3. It also out-rewarded greedy on the canonical and frontier-crews stages.

[C] Honest caveats, disclosed rather than hidden: (a) three eval seeds per stage is a small sample — the stage-4 sweep is suggestive, not conclusive; (b) PPO trained on exactly one stage (canonical) and generalized to a harder one — good news, but one training run at one seed; (c) on frontier adjudication PPO's mean *reward* (134.0) is lower than greedy's (221.4) despite the higher win rate — the §11.1 reward/skill inversion again: raw reward is not a skill metric; (d) the policy ranks heuristic candidates, it does not propose arbitrary crews — this is candidate-restricted RL, and no claim is made about the full 9,585,732-action space; (e) entropy fell from ~4.17 to ~0.16 over training, so the final policy is nearly deterministic — appropriate here, but worth noting for any future stochasticity requirements.

### 11.5 v5 receipts — sparse-reward PPO training and Lean-gate re-run (2026-01-01)

[D] `train_ppo.py` gained `--reward-mode {shaped,sparse}` (commit on this branch): the flag threads reward mode through the training env, the PPO eval rollouts, and all league members so every policy in a receipt shares one accounting mode. Two sparse runs were executed on the shared box under external CPU contention; wall-clock is reported, not compared across modes.

#### 11.5.1 Sparse PPO on the saturated canonical stage (`ppo_sparse_receipt.json`)

[D] Same config as the shaped v4 run — stage index 3 (canonical board, difficulty 1.0), Discrete(65) candidate restriction, sparse reward, seed 2026 — 32,768 timesteps in 7,444.4 s (**4.40 timesteps/s**, contention-degraded vs 12.18 shaped). League evaluation under sparse reward, held-out eval seeds {3035, 4044, 5053}:

| stage | policy | win_rate | mean_reward (sparse) | mean_depth | mean_drops |
|---|---|---:|---:|---:|---:|
| canonical board | all three | 1.000 | 5.00 | 13.0 | 3.0/3.0/5.0 |
| frontier adjudication | ppo_candidate_restricted | 0.667 | 3.33 | 12.7 | 8.3 |
| frontier adjudication | greedy_reference | 0.333 | 1.67 | 12.3 | 8.3 |
| frontier adjudication | random_reference | 0.000 | 0.00 | 12.0 | 9.0 |
| frontier crews / pair synergy / single-disc | all three | 1.000 | 5.00 | 13.0 | — |

[C] Reading: training on a stage where sparse reward is flat (ep_rew_mean pinned at 5.0 — every episode wins, zero advantage signal) produced a policy that still beat greedy on the held-out frontier stage (0.667 vs 0.333) — the top-64 candidate prior carries real skill — but did not reach the shaped run's 1.000. One episode separates 0.667 from 1.000 at n=3; treat as suggestive. Sparse reward on saturated stages cannot teach frontier discrimination because there is none to learn.

#### 11.5.2 Sparse PPO on frontier adjudication (`ppo_sparse_stage4_receipt.json`)

[D] Same wrapper/config, trained directly on stage index 4 (frontier adjudication, difficulty 1.15, drops 9, noise 0.6) — the stage where reward actually discriminates — sparse reward throughout, **16,384 timesteps** (half the shaped budget; disclosed budget reduction under box contention, not a tuned choice) in 1,836.6 s (**8.92 timesteps/s**). Training reward climbed from ~2.3 to ~3.9 mean during the run — sparse signal was learnable. League evaluation under sparse reward:

| stage | policy | win_rate | mean_reward (sparse) | mean_depth | mean_drops |
|---|---|---:|---:|---:|---:|
| frontier adjudication | ppo_candidate_restricted | **1.000** | 5.00 | 13.0 | 9.0 |
| frontier adjudication | greedy_reference | 0.333 | 1.67 | 12.3 | 8.3 |
| frontier adjudication | random_reference | 0.000 | 0.00 | 12.0 | 9.0 |
| all other stages | all three | 1.000 | 5.00 | 13.0 | — |

[D] Headline: **sparse-reward PPO learned the hardest curriculum stage to win 3/3** — matching the shaped run's frontier result at half the timesteps, with terminal-only reward. This closes the v4 residual "sparse-reward PPO/actor-critic training is untested" for candidate-restricted PPO.

[C] Honest caveats: (a) this run trained *on* the stage it was evaluated on — it demonstrates sparse reward is sufficient signal where reward discriminates, not cross-stage generalization (the shaped run's stage-3→4 generalization remains the stronger claim); (b) 3 eval seeds, one training seed — small-n; (c) mean drops 9.0 vs shaped's 6.0 — the sparse policy wins but is less drop-efficient (it never saw drop-cost signal); (d) still candidate-restricted, still not full-catalogue RL; (e) actor-critic and other sparse-reward learners remain untested.

#### 11.5.3 Lean-gate re-run of the Yett ledger's cited modules (2026-01-01)

[D] The v3 caveat "the Lean gate was not re-run this session" is narrowed: every `.lean` module `yett_ledger.json` cites was re-elaborated fresh under the pinned toolchain (`leanprover/lean4:v4.33.0-rc1`, warm `.lake` cache) using the gate's own per-file checks (`lake env lean`, exit status + no `sorry` + standard axioms only + no custom axioms) — the same logic as `verify_all_proofs.sh`'s `_verify_one`:

- **16/16 modules OK, 0 FAIL**: `E8CartanDeterminant`, `E8CartanInverseLaws`, `E8NormalizedLatticeSelfDuality`, `E8NormalizedSimpleRootGram`, `E8NormalizedSimpleRootIntegrality`, `E8SimpleRootCovolume`, `E8SimpleRootGeneration`, `E8SimpleRootLatticeBasis`, `E8SimpleRootLatticeTransport`, `E8SimpleRootNormalizedTransport`, `E8SimpleRootRealIndependence`, `E8ThetaInitialCoefficients`, `E8ThetaRamanujanBridge`, `E8ThetaRamanujanHeckeReceipt`, `EisensteinDeltaCoefficients`, `HorizonScale`.

[O] Scope honesty: this re-verifies the *ledger's evidentiary basis*, not the full 402-target corpus gate (a CI-scale sharded job). The ledger entries' receipts are now freshly machine-checked rather than cite-only; corpus-wide gate freshness remains a Res-Nova CI matter.
