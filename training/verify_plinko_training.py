#!/usr/bin/env python3
"""verify_plinko_training.py — receipt for the BLK-4012/4019/4020 Plinko training harness v2.

Checks the executable contract only. It does not claim that the smoke policy is
strong; it verifies that environment, roster, reward, MCTS, self-play,
curriculum, and spec invariants are present, deterministic, and internally
consistent, and it measures the greedy/random baseline floor.
"""

from __future__ import annotations

import json as _json
import random
import sys
from pathlib import Path

import numpy as np
from gymnasium.utils.env_checker import check_env as gym_check_env
from stable_baselines3.common.env_checker import check_env as sb3_check_env

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

from plinko_training import (  # noqa: E402
    ACTION_COUNT_MAX_CREW_3,
    COLS,
    N_THINKERS,
    ROSTER,
    ROWS,
    THINKERS,
    Curriculum,
    MCTSPlanner,
    PlinkoTrainingEnv,
    SimDisc,
    action_count,
    action_mask,
    build_action_catalog,
    build_board,
    candidate_actions,
    candidate_actions_fast,
    cell_at,
    decode_action,
    encode_crew,
    find_path,
    sample_legal_action,
    score_action_against_targets,
    target_cells,
)
from ppo_wrapper import CandidateRestrictedEnv  # noqa: E402
from train_selfplay import rollout_greedy_episode, rollout_random_episode, run_self_play_smoke  # noqa: E402
import copy as _copy  # noqa: E402
import shutil  # noqa: E402
import tempfile  # noqa: E402

import adjudicate_yett  # noqa: E402
import plinko_training  # noqa: E402

RESULTS = []


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok), detail))
    print(f"[{'PASS' if ok else 'FAIL'}] {name}" + (f"  -- {detail}" if detail else ""))


board_a = build_board(2026)
board_b = build_board(2026)
board_c = build_board(2027)
check("B1 board has reference shape 13 rows x 6 columns = 78 cells", len(board_a) == 78 and ROWS == 13 and COLS == 6, f"cells={len(board_a)}")
check("B2 board generation is seed deterministic", [c.diff for c in board_a] == [c.diff for c in board_b], "seed 2026 twice")
check("B3 distinct seeds produce distinct boards", [c.diff for c in board_a] != [c.diff for c in board_c], "2026 vs 2027")

names = [t.name for t in THINKERS]
yett = ROSTER[-1]
check(
    "B4 roster is production 385 + Yett = 386 discs, production order, six strengths each",
    len(THINKERS) == len(ROSTER) == N_THINKERS == 386
    and len(set(names)) == 386
    and names[0] == "Galileo"
    and "Lorentz" in names
    and "Thales" in names
    and names[-1] == "R.W. Yett"
    and all(len(t.p) == 6 for t in THINKERS),
    f"thinkers={len(THINKERS)}",
)
check(
    "B5 Yett disc derives z through the production rule from ledger-verified strengths only",
    abs(THINKERS[-1].z - 0.05) < 1e-9 and THINKERS[-1].p == (0.0, 0.0, 0.0, 5.0, 6.0, 0.0) and THINKERS[-1].primary == 4,
    f"z={THINKERS[-1].z:.4f} strengths={THINKERS[-1].p}",
)
_prov = _json.loads((ROOT / "roster386.json").read_text(encoding="utf-8"))["provenance"]
check(
    "B6 roster provenance names the production source commit and extraction script",
    _prov["source_commit"] == "d8bd483" and "extract_roster.mjs" in _prov["extraction_script"] and "plinko-physics" in _prov["source_repo"],
    "roster386.json provenance",
)

check("A1 lazy max-crew-3 action count is 1 + 386 + 74,305 + 9,511,040 = 9,585,732", ACTION_COUNT_MAX_CREW_3 == 9585732 == action_count(386, 3) and action_count(30, 3) == 4526, f"n={ACTION_COUNT_MAX_CREW_3}")
small = build_action_catalog(n_thinkers=8, max_crew_size=3)
agree = all(decode_action(a, 8, 3) == crew and encode_crew(crew, 8, 3) == a for a, crew in enumerate(small))
check("A2 lazy indexing agrees with itertools enumeration on a small roster", agree, f"checked={len(small)}")
rng = random.Random(0)
samples = [rng.randrange(ACTION_COUNT_MAX_CREW_3) for _ in range(400)] + [0, 1, 386, 387, ACTION_COUNT_MAX_CREW_3 - 1]
roundtrip = all(encode_crew(decode_action(a)) == a for a in samples)
nodup = all(len(set(decode_action(a))) == len(decode_action(a)) for a in samples)
check("A3 boundary and sampled actions round-trip duplicate-free through lazy encoding", roundtrip and nodup and decode_action(0) == (), f"checked={len(samples)}")

env = PlinkoTrainingEnv(seed=2026)
obs, info = env.reset(seed=123)
obs2, _ = env.reset(seed=123)
check("G1 reset observation matches flat Gymnasium space and is finite", obs.shape == env.observation_space.shape == (ROWS * COLS * 6 + 6 + 386,) and obs.dtype == np.float32 and np.all(np.isfinite(obs)), f"shape={obs.shape}")
check("G2 reset is reproducible for the same explicit seed", np.array_equal(obs, obs2), "seed 123 twice")
mask = action_mask(env)
check("G3 initial action mask is exact-shaped and fully legal within drop budget", mask.shape == (env.action_space.n,) and mask.dtype == np.int8 and int(mask.sum()) == env.action_space.n, f"legal={mask.sum()}")
sampler_rng = random.Random(1)
sampled = [sample_legal_action(env, sampler_rng) for _ in range(300)]
check("G4 O(1) legal sampler only emits budget-legal actions", all(len(decode_action(a)) <= min(3, env.max_drops) for a in sampled), f"sampled={len(sampled)}")
gym_check_env(PlinkoTrainingEnv(seed=2026), skip_render_check=True)
sb3_check_env(PlinkoTrainingEnv(seed=2026), warn=False, skip_render_check=True)
check("G5 Gymnasium and Stable-Baselines3 environment checkers both pass", True, "check_env exit 0")

easy = PlinkoTrainingEnv(seed=2026, difficulty_scale=0.0, max_drops=3)
easy.reset(seed=99)
_, reward, terminated, truncated, easy_info = easy.step(encode_crew((0,)))
check("R1 zero-difficulty Galileo fall connects top-to-bottom path", terminated and not truncated and easy_info["path_connected"], f"path={easy_info['path_connected']}")
check("R2 scalar reward exactly sums decomposed reward parts", abs(reward - sum(easy_info["reward_parts"].values())) < 1e-9, f"reward={reward:.6f}")
check("R3 win and bottom bonuses are both present on the trivial board", easy_info["reward_parts"]["win"] == 5.0 and easy_info["reward_parts"]["bottom"] >= 1.0, str({k: easy_info["reward_parts"][k] for k in ("win", "bottom")}))


def rigged(cell_diff, row=1):
    e = PlinkoTrainingEnv(seed=2026, difficulty_scale=1.0, noise_scale=0.0, max_drops=6)
    e.reset(seed=5)
    thinker = next(t for t in THINKERS if t.name == "Ramanujan")
    target = cell_at(e.board, 1, row)
    target.diff = thinker.p[target.domain] + cell_diff
    target.lit = True
    target.lit_batch = 1
    target.z_sides["physics"] = "Newton"
    for cell in e.board:
        if cell is not target:
            cell.diff = 100.0
    return e, thinker, target


rp_keys = ("pass_cell", "depth", "crack", "merge", "fake_merge", "bottom", "win", "drop_cost", "stall_penalty", "pass_penalty")

env_g, thinker_g, target_g = rigged(-0.5)
rp = {k: 0.0 for k in rp_keys}
events_g = env_g._simulate_disc(SimDisc(thinker_g, 2.0, 0), [thinker_g], 2, rp)
merge_events = [e for e in events_g if e["type"] == "merge"]
expected_g = env_g.merge_weight * 1 * ((target_g.row + 1) / ROWS)
check(
    "R4 genuine merge pays merge_weight x ordinal^2 x (row+1)/ROWS",
    len(merge_events) == 1 and abs(rp["merge"] - expected_g) < 1e-9 and rp["fake_merge"] == 0.0 and merge_events[0]["margin_without_foothold"] >= 0.0,
    f"merge={rp['merge']:.4f} expected={expected_g:.4f}",
)

env_f, thinker_f, target_f = rigged(+0.5)
rp_f = {k: 0.0 for k in rp_keys}
events_f = env_f._simulate_disc(SimDisc(thinker_f, 2.0, 0), [thinker_f], 2, rp_f)
fake_events = [e for e in events_f if e["type"] == "fake_merge"]
expected_f = -env_f.fake_merge_weight * 1 * ((target_f.row + 1) / ROWS)
check(
    "R5 foothold-carried merge is a fake merge and draws penalty not reward",
    len(fake_events) == 1 and abs(rp_f["fake_merge"] - expected_f) < 1e-9 and rp_f["merge"] == 0.0 and fake_events[0]["margin_without_foothold"] < 0.0 and env_f.fake_merge_total == 1,
    f"fake_merge={rp_f['fake_merge']:.4f} expected={expected_f:.4f}",
)
check(
    "R6 board state stays truthful under a fake merge",
    "maths" in target_f.z_sides and "physics" in target_f.z_sides,
    "z_sides converged regardless of reward credit",
)

env_q = PlinkoTrainingEnv(seed=2026, difficulty_scale=1.0, noise_scale=0.0, max_drops=12)
env_q.reset(seed=5)
thinker_q = next(t for t in THINKERS if t.name == "Ramanujan")
for row in (1, 4):
    tcell = cell_at(env_q.board, 1, row)
    tcell.diff = thinker_q.p[tcell.domain] - 0.5
    tcell.lit = True
    tcell.lit_batch = 1
    tcell.z_sides["physics"] = "Newton"
for cell in env_q.board:
    if not cell.lit:
        cell.diff = 100.0
rp1 = {k: 0.0 for k in rp_keys}
env_q._simulate_disc(SimDisc(thinker_q, 2.0, 0), [thinker_q], 2, rp1)
rp2 = {k: 0.0 for k in rp_keys}
env_q._simulate_disc(SimDisc(thinker_q, 2.0, 3), [thinker_q], 3, rp2)
ratio = rp2["merge"] / rp1["merge"] if rp1["merge"] else 0.0
check(
    "R7 merge reward is quadratic in merge count and linear in depth",
    abs(rp1["merge"] - env_q.merge_weight * 1 * (2 / ROWS)) < 1e-9 and abs(rp2["merge"] - env_q.merge_weight * 4 * (5 / ROWS)) < 1e-9 and abs(ratio - 10.0) < 1e-6,
    f"first={rp1['merge']:.4f} second={rp2['merge']:.4f} ratio={ratio:.2f}",
)

clean = PlinkoTrainingEnv(seed=2026, difficulty_scale=3.0, max_drops=2, fall_mode="clean_fall")
clean.reset(seed=5)
_, _, _, _, clean_info = clean.step(encode_crew((3,)))
clean_cracks = [e for e in clean_info["events"] if e["type"] == "crack"]
clean_spent = [e for e in clean_info["events"] if e["type"] == "spent"]
check("D1 clean-fall failure emits exactly one crack then spent", len(clean_cracks) == 1 and len(clean_spent) == 1 and clean_spent[0]["retries"] == 1, f"cracks={len(clean_cracks)}, spent={len(clean_spent)}")
check("D2 clean-fall leaves no settled mid-board residue", clean.settled_discs == [] and not any(e["type"] == "settled" for e in clean_info["events"]), "settled=0")

legacy = PlinkoTrainingEnv(seed=2026, difficulty_scale=3.0, max_drops=2, fall_mode="legacy_hung_up")
legacy.reset(seed=5)
_, _, _, _, legacy_info = legacy.step(encode_crew((3,)))
check("D3 legacy mode preserves hung-up settled regression semantics", any(e["type"] == "settled" for e in legacy_info["events"]) and len(legacy.settled_discs) == 1, f"settled={len(legacy.settled_discs)}")

cells = build_board(2026)
for row in range(ROWS):
    col = 1 if row % 2 == 0 else 2
    next(c for c in cells if c.row == row and c.col == col).lit = True
path = find_path(cells)
check("P1 pathfinder accepts an eight-neighbour zig-zag top-to-bottom path", path is not None and path[0].row == 0 and path[-1].row == ROWS - 1, f"path_len={len(path) if path else 0}")

cur = Curriculum(seed=7)
stages = [cur.stage_for_iteration(i) for i in range(cur.length)]
check("C1 curriculum has five ordered stages ending at frontier adjudication", len(stages) == 5 and stages[0].name == "single-disc clean fall" and stages[-1].name == "frontier adjudication", "stage count/order")
check("C2 curriculum difficulty is nondecreasing and reaches at least canonical 1.0", [s.difficulty_scale for s in stages] == sorted(s.difficulty_scale for s in stages) and stages[-1].difficulty_scale >= 1.0, str([s.difficulty_scale for s in stages]))
check("C3 curriculum evaluation seeds are reproducible", Curriculum(seed=7).eval_seed(3) == cur.eval_seed(3) and cur.eval_seed(3) != cur.eval_seed(4), "eval_seed")


def mcts_env():
    e = PlinkoTrainingEnv(seed=2026, difficulty_scale=0.8, max_drops=8)
    e.reset(seed=11)
    return e


planner_a = MCTSPlanner(simulations=5, candidate_count=10, seed=17)
planner_b = MCTSPlanner(simulations=5, candidate_count=10, seed=17)
action_a, receipt_a = planner_a.search(mcts_env())
action_b, receipt_b = planner_b.search(mcts_env())
check("M1 MCTS returns the same legal action for the same seed", action_a == action_b and 0 <= action_a < mcts_env().action_space.n and len(decode_action(action_a)) <= 3, f"action={action_a}")
check("M2 MCTS emits simulation and visit-count receipts", receipt_a["simulations"] == 5 and receipt_a["root_visits"] >= 1 and receipt_a["candidate_count"] == 10, f"root_visits={receipt_a['root_visits']}")

sp_a = run_self_play_smoke(seed=23, iterations=1, episodes_per_iteration=1)
sp_b = run_self_play_smoke(seed=23, iterations=1, episodes_per_iteration=1)
check("S1 self-play smoke receipt is deterministic", sp_a == sp_b, "same seed twice")
check("S2 self-play league includes current, greedy, and random references", {"current_policy", "greedy_reference", "random_reference"} <= set(sp_a["league"]), str(sorted(sp_a["league"])))
check("S3 self-play league metrics are finite and bounded", np.isfinite(sp_a["league"]["current_policy"]["mean_reward"]) and 0.0 <= sp_a["league"]["current_policy"]["win_rate"] <= 1.0, f"win_rate={sp_a['league']['current_policy']['win_rate']:.3f}")
check("S4 smoke training updates the linear policy weights", any(abs(w) > 1e-9 for w in sp_a["weights"]), f"max|w|={max(abs(w) for w in sp_a['weights']):.6f}")

# Yett disc: machine-verified, peerless, self-adjudicating (ry's 2026-12-26 design).
_ledger = _json.loads((ROOT / "yett_ledger.json").read_text(encoding="utf-8"))
_strengths_ok = True
for _d in range(6):
    _rows = [x["verified_row"] for x in _ledger["domains"][str(_d)]["verified"]]
    if _ledger["domains"][str(_d)]["strength"] != (round((max(_rows) + 1) / 13 * 10) if _rows else 0):
        _strengths_ok = False
check(
    "Y1 ledger strengths obey the mechanical rule and every verified entry cites receipts",
    _strengths_ok and all(x.get("receipt") and x.get("target") for d in range(6) for x in _ledger["domains"][str(d)]["verified"]),
    f"strengths={_ledger['computed']['verified_strengths']}",
)

env_y = PlinkoTrainingEnv(seed=2026, difficulty_scale=1.0, noise_scale=0.0, max_drops=6)
env_y.reset(seed=5)
yett_t = THINKERS[-1]
targ = cell_at(env_y.board, 0, 1)
targ.diff = 3.0
for _c in env_y.board:
    if _c is not targ and _c.row == 1:
        _c.diff = 100.0
rp_y = {k: 0.0 for k in rp_keys}
events_y = env_y._simulate_disc(SimDisc(yett_t, 1.0, 0), [yett_t], 1, rp_y)
blocked_y = [e for e in events_y if e["type"] == "postulate_blocked"]
check(
    "Y2 postulate_blocked fires inside the postulated frontier and is never scored",
    len(blocked_y) >= 1 and blocked_y[0]["scored"] is False and all("postulate" not in k for k in rp_y),
    f"events={len(blocked_y)} claim={blocked_y[0]['claim'][:60] if blocked_y else 'none'}...",
)

stripped = _copy.deepcopy(plinko_training.YETT_LEDGER)
for _d in range(6):
    stripped["domains"][str(_d)]["postulated"] = []
def _yett_margin():
    e = PlinkoTrainingEnv(seed=2026, difficulty_scale=1.0, noise_scale=0.0, max_drops=6)
    e.reset(seed=5)
    t2 = cell_at(e.board, 0, 1)
    t2.diff = 3.0
    for _c in e.board:
        if _c is not t2 and _c.row == 1:
            _c.diff = 100.0
    rp2 = {k: 0.0 for k in rp_keys}
    ev = e._simulate_disc(SimDisc(yett_t, 1.0, 0), [yett_t], 1, rp2)
    return [x for x in ev if x["type"] == "crack"][0]["margin"]
m_with = _yett_margin()
saved = plinko_training.YETT_LEDGER
plinko_training.YETT_LEDGER = stripped
m_without = _yett_margin()
plinko_training.YETT_LEDGER = saved
check(
    "Y3 postulates never enter margin arithmetic (god-mode guard)",
    abs(m_with - m_without) < 1e-12,
    f"margin with={m_with:.4f} without={m_without:.4f}",
)

with tempfile.TemporaryDirectory() as _tmp:
    fix = Path(_tmp) / "ledger.json"
    shutil.copy(ROOT / "yett_ledger.json", fix)
    led = adjudicate_yett.load(fix)
    led = adjudicate_yett.adjudicate(led, 0, 0, "res-nova/VERIFIER_FIXTURE_RECEIPT.md", 7)
    adjudicate_yett.save(led, fix)
    led2 = adjudicate_yett.load(fix)
    convert_ok = led2["domains"]["0"]["strength"] == 6 and len(led2["domains"]["0"]["postulated"]) == 0
    try:
        adjudicate_yett.adjudicate(led2, 2, 0, "", 5)
        no_receipt_blocked = False
    except ValueError:
        no_receipt_blocked = True
check(
    "Y4 adjudication converts postulate to verified by rule and refuses conversion without a receipt",
    convert_ok and no_receipt_blocked,
    "fixture conversion exit-ok",
)

# Baseline floor: greedy vs random across the difficulty sweep on the v2 reward.
floor_rows = []
for diff in (0.85, 1.0, 1.15):
    for seed in (101, 202):
        env_g2 = PlinkoTrainingEnv(seed=seed, difficulty_scale=diff, max_drops=10, max_crew_size=3)
        env_g2.reset(seed=seed)
        g = rollout_greedy_episode(env_g2)
        env_r2 = PlinkoTrainingEnv(seed=seed, difficulty_scale=diff, max_drops=10, max_crew_size=3)
        env_r2.reset(seed=seed)
        r = rollout_random_episode(env_r2, seed + 91)
        floor_rows.append({"difficulty": diff, "seed": seed, "greedy": g, "random": r})
gmean = float(np.mean([row["greedy"]["reward"] for row in floor_rows]))
rmean = float(np.mean([row["random"]["reward"] for row in floor_rows]))
gdepth = float(np.mean([row["greedy"]["depth"] for row in floor_rows]))
rdepth = float(np.mean([row["random"]["depth"] for row in floor_rows]))
print(f"baseline floor: greedy reward {gmean:.3f} depth {gdepth:.2f} | random reward {rmean:.3f} depth {rdepth:.2f} (6 boards)")
check("F1 baseline floor measured: greedy and random references separated on the sweep", np.isfinite(gmean) and np.isfinite(rmean) and gmean != rmean, f"greedy={gmean:.3f} random={rmean:.3f}")
check("F2 greedy reference reaches at least the random reference depth on the sweep", gdepth >= rdepth - 1e-9, f"greedy_depth={gdepth:.2f} random_depth={rdepth:.2f}")

# v4: sparse reward mode, vectorized candidate generator, PPO wrapper.
env_sp = PlinkoTrainingEnv(seed=2026, difficulty_scale=0.0, max_drops=3, reward_mode="sparse")
env_sp.reset(seed=99)
_, sp_reward, sp_term, sp_trunc, sp_info = env_sp.step(encode_crew((0,)))
check(
    "V1 sparse mode pays only the terminal win component",
    sp_term and not sp_trunc and sp_reward == 5.0 and sp_info["reward_parts"] == {"win": 5.0} and sp_info["shaped_reward"] > 5.0 and sp_info["reward_mode"] == "sparse",
    f"reward={sp_reward} shaped={sp_info['shaped_reward']}",
)
env_sp2 = PlinkoTrainingEnv(seed=2026, difficulty_scale=3.0, max_drops=2, reward_mode="sparse")
env_sp2.reset(seed=5)
_, sp2_reward, _, _, sp2_info = env_sp2.step(encode_crew((3,)))
check(
    "V2 sparse mode zeroes crack/stall/drop credit and leaves pass unpunished",
    sp2_reward == 0.0 and sp2_info["reward_parts"] == {"win": 0.0} and sp2_info["shaped_reward"] < 0.0,
    f"reward={sp2_reward} shaped={sp2_info['shaped_reward']:.3f}",
)


def _mode_trace(mode):
    e = PlinkoTrainingEnv(seed=2026, difficulty_scale=0.85, max_drops=6, max_crew_size=2, noise_scale=0.3, reward_mode=mode)
    e.reset(seed=77)
    rows = []
    while e.path_cells is None and e.drops_used < e.max_drops:
        a = candidate_actions(e, 6, include_pass=False)[0]
        o, r, t, tr, i = e.step(a)
        rows.append((o.tolist(), a, t, tr, [ev["type"] for ev in i["events"]]))
        if t or tr:
            break
    return rows, e.path_cells is not None


tr_shaped, win_shaped = _mode_trace("shaped")
tr_sparse, win_sparse = _mode_trace("sparse")
check(
    "V3 sparse and shaped modes share identical observations, actions, events, and termination",
    win_shaped == win_sparse and tr_shaped == tr_sparse,
    f"steps={len(tr_shaped)} win={win_shaped}",
)

env_f = PlinkoTrainingEnv(seed=3035, max_drops=10, max_crew_size=3, difficulty_scale=1.0, noise_scale=0.5)
env_f.reset(seed=3035)
ref_c = candidate_actions(env_f, 24, include_pass=True, anchor_count=40)
fast_c = candidate_actions_fast(env_f, 24, include_pass=True, anchor_count=40)
targets_f = target_cells(env_f.board, env_f.deepest)
ref_min = min(score_action_against_targets(THINKERS, env_f.decode(a), targets_f, env_f.difficulty_scale) for a in ref_c if a != 0)
fast_ok = (
    len(fast_c) == len(ref_c)
    and fast_c[0] == ref_c[0]
    and all(
        a == 0 or score_action_against_targets(THINKERS, env_f.decode(a), targets_f, env_f.difficulty_scale) >= ref_min - 1e-6
        for a in fast_c
    )
    and all(len(env_f.decode(a)) <= min(env_f.max_crew_size, env_f.max_drops) for a in fast_c if a != 0)
)
check("V4 vectorized candidate_actions_fast agrees with the reference top candidate and plateau", fast_ok, f"top={fast_c[0]} overlap={len(set(fast_c) & set(ref_c))}/{len(ref_c)}")

_wrapped = CandidateRestrictedEnv(
    PlinkoTrainingEnv(seed=900001, max_drops=10, max_crew_size=3, difficulty_scale=1.0, noise_scale=0.5),
    n_candidates=32,
    seed=3,
)
_wrapped.reset(seed=3035)
_wrap_rng = random.Random(0)
_wrap_ok = _wrapped.action_space.n == 33
for _ in range(12):
    _wa = _wrap_rng.randrange(_wrapped.action_space.n)
    _wo, _wr, _wt, _wtr, _wi = _wrapped.step(_wa)
    _real = _wi["real_action"]
    _crew = decode_action(_real)
    if _real == 0:
        _wrap_ok = _wrap_ok and _wa == _wrapped.pass_index
    else:
        _wrap_ok = _wrap_ok and len(_crew) <= min(_wrapped.env.max_crew_size, _wrapped.env.max_drops - _wrapped.env.drops_used + len(_crew))
    if _wt or _wtr:
        break
check("V5 candidate-restricted wrapper emits only budget-legal env actions and pass maps to action 0", _wrap_ok, "Discrete(33) rollout")

spec_path = ROOT / "PLINKO_TRAINING_GAME_SPEC_2026-12-26.md"
spec = spec_path.read_text(encoding="utf-8") if spec_path.exists() else ""
required_terms = ["environment", "reward", "self-play", "MCTS", "curriculum", "diff target map", "finite-horizon Markov decision process", "fake merge", "roster386.json", "9,585,732", "peerless", "postulate", "adjudicat"]
check("X1 method spec exists and names all required method components", spec_path.exists() and all(t.lower() in spec.lower() for t in required_terms), "spec sections")
check("X2 all eight reconstructed enhancements E1-E8 are present", all(f"E{i}" in spec for i in range(1, 9)), "E1..E8")
check("X3 spec explicitly preserves Ryan's game-rule guardrail", "Ryan’s game-rule guardrail is preserved" in spec and "training-mode target" in spec, "guardrail")
check("X4 spec discloses the v2 interpretation risk for the compressed fix titles", "interpretation risk" in spec and "provisional" in spec.lower(), "v2 disclosure")

fails = [r for r in RESULTS if not r[1]]
print(f"\n{len(RESULTS) - len(fails)}/{len(RESULTS)} PASS")
if fails:
    for name, _, _ in fails:
        print(f"  FAILED: {name}")
sys.exit(1 if fails else 0)
