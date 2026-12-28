"""Contract tests for the BLK-4012/4019/4020 Plinko training-game harness."""

from __future__ import annotations

import math

import numpy as np
import pytest

from plinko_training import (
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
    cell_at,
    decode_action,
    encode_crew,
    find_path,
    legal_action_ranges,
    sample_legal_action,
    score_action_against_targets,
    target_cells,
)
from train_selfplay import run_self_play_smoke

import random

import adjudicate_yett
import plinko_training


def test_board_generation_is_deterministic_and_has_reference_shape():
    a = build_board(2026)
    b = build_board(2026)
    c = build_board(2027)
    assert len(a) == ROWS * COLS == 78
    assert len({cell.row for cell in a}) == ROWS
    assert len({cell.col for cell in a}) == COLS
    assert [cell.diff for cell in a] == [cell.diff for cell in b]
    assert [cell.diff for cell in a] != [cell.diff for cell in c]
    assert all(cell.label for cell in a)
    assert all(not cell.lit and cell.attempts == 0 for cell in a)


def test_roster_is_production_385_plus_yett_386():
    assert len(THINKERS) == len(ROSTER) == N_THINKERS == 386
    names = [t.name for t in THINKERS]
    assert len(set(names)) == 386
    # production order: founding first, Galileo first, Lorentz present (386-build fix)
    assert names[0] == "Galileo"
    assert "Lorentz" in names
    assert "Thales" in names and "Robert Wilson" in names
    # the 386th disc is R.W. Yett, declared provisional pending ry's own numbers
    yett = THINKERS[-1]
    assert yett.name == "R.W. Yett"
    assert ROSTER[-1].get("provisional") is True
    assert all(len(t.p) == 6 for t in THINKERS)


def test_action_count_and_layout_at_production_roster():
    assert ACTION_COUNT_MAX_CREW_3 == 1 + 386 + 74305 + 9511040 == 9585732
    assert action_count(30, 3) == 4526  # v1 roster cross-check


def test_lazy_action_indexing_matches_itertools_on_small_roster():
    catalog = build_action_catalog(n_thinkers=8, max_crew_size=3)
    assert len(catalog) == action_count(8, 3)
    for action, crew in enumerate(catalog):
        assert decode_action(action, 8, 3) == crew
        assert encode_crew(crew, 8, 3) == action


def test_lazy_action_indexing_round_trips_boundaries_and_samples():
    total = ACTION_COUNT_MAX_CREW_3
    boundaries = [0, 1, 2, 386, 387, 386 + 74305, 386 + 74305 + 1, total - 1]
    rng = random.Random(0)
    samples = [rng.randrange(total) for _ in range(300)]
    for action in boundaries + samples:
        crew = decode_action(action)
        assert len(set(crew)) == len(crew) <= 3
        assert encode_crew(crew) == action
    assert decode_action(0) == ()
    # layout: singletons are actions 1..386 in order
    assert decode_action(1) == (0,)
    assert decode_action(386) == (385,)


def test_reset_is_gymnasium_shaped_seeded_and_masked():
    env = PlinkoTrainingEnv(seed=2026)
    obs, info = env.reset(seed=123)
    assert obs.shape == env.observation_space.shape
    assert obs.shape == (ROWS * COLS * 6 + 6 + 386,)
    assert obs.dtype == np.float32
    assert np.all(np.isfinite(obs))
    assert {"seed", "drops_used", "path_connected"} <= set(info)
    mask = action_mask(env)
    assert mask.shape == (env.action_space.n,)
    assert mask.dtype == np.int8
    assert mask[0] == 1
    assert mask.sum() == env.action_space.n
    obs2, _ = env.reset(seed=123)
    assert np.array_equal(obs, obs2)


def test_legal_action_ranges_and_sampler_never_materialize_catalog():
    env = PlinkoTrainingEnv(seed=2026)
    env.reset(seed=3)
    rng = random.Random(5)
    for _ in range(200):
        action = sample_legal_action(env, rng)
        crew = decode_action(action)
        assert len(crew) <= min(3, env.max_drops - env.drops_used)
    ranges = legal_action_ranges(386, 3, 12)
    assert ranges[0] == (0, 1) and sum(e - s for s, e in ranges) == ACTION_COUNT_MAX_CREW_3
    # with one drop left only pass + singletons are legal
    tight = legal_action_ranges(386, 3, 1)
    assert sum(e - s for s, e in tight) == 1 + 386


def test_zero_difficulty_clean_fall_connects_path_and_reward_parts_sum():
    env = PlinkoTrainingEnv(seed=2026, difficulty_scale=0.0, max_drops=3)
    env.reset(seed=99)
    action = encode_crew((0,))  # Galileo enters over Motion & Gravity.
    obs, reward, terminated, truncated, info = env.step(action)
    assert terminated and not truncated
    assert info["path_connected"] is True
    assert any(ev["type"] == "bottom" for ev in info["events"])
    assert reward == pytest.approx(sum(info["reward_parts"].values()))
    assert info["reward_parts"]["win"] > 0
    assert obs.shape == env.observation_space.shape


def test_clean_fall_never_leaves_hung_up_settled_discs():
    env = PlinkoTrainingEnv(seed=2026, difficulty_scale=3.0, max_drops=2, fall_mode="clean_fall")
    env.reset(seed=5)
    _, _, _, _, info = env.step(encode_crew((3,)))
    assert any(ev["type"] == "crack" for ev in info["events"])
    assert any(ev["type"] == "spent" for ev in info["events"])
    assert not any(ev["type"] == "settled" for ev in info["events"])
    assert env.settled_discs == []


def test_legacy_mode_preserves_hung_up_stall_semantics_for_diff_target_regression():
    env = PlinkoTrainingEnv(seed=2026, difficulty_scale=3.0, max_drops=2, fall_mode="legacy_hung_up")
    env.reset(seed=5)
    _, _, _, _, info = env.step(encode_crew((3,)))
    assert any(ev["type"] == "settled" for ev in info["events"])
    assert len(env.settled_discs) == 1


def test_find_path_requires_lit_top_to_bottom_connectivity():
    cells = build_board(2026)
    assert find_path(cells) is None
    chain = []
    for row in range(ROWS):
        col = 1 if row % 2 == 0 else 2
        cell = next(c for c in cells if c.row == row and c.col == col)
        cell.lit = True
        chain.append(cell)
    path = find_path(cells)
    assert path is not None
    assert path[0].row == 0
    assert path[-1].row == ROWS - 1


def test_curriculum_is_reproducible_and_ramps_to_canonical_difficulty():
    cur = Curriculum(seed=7)
    stages = [cur.stage_for_iteration(i) for i in range(cur.length)]
    names = [s.name for s in stages]
    assert names[0] == "single-disc clean fall"
    assert names[-1] == "frontier adjudication"
    diffs = [s.difficulty_scale for s in stages]
    assert diffs == sorted(diffs)
    assert stages[-1].difficulty_scale >= 1.0
    assert stages[-1].max_crew_size == 3
    cur2 = Curriculum(seed=7)
    assert cur2.eval_seed(3) == cur.eval_seed(3)
    assert cur2.eval_seed(3) != cur.eval_seed(4)


def _maths_thinker(name="Ramanujan"):
    return next(t for t in THINKERS if t.name == name)


def _rigged_merge_env(cell_diff: float, row: int = 1):
    """Board rigged so a maths-side disc at (col 2, row 0) must evaluate the
    physics-lit cell at (col 1, row `row`); the other branch is impassable."""
    env = PlinkoTrainingEnv(seed=2026, difficulty_scale=1.0, noise_scale=0.0, max_drops=6)
    env.reset(seed=5)
    thinker = _maths_thinker()
    target = cell_at(env.board, 1, row)
    own = thinker.p[target.domain]
    target.diff = own + cell_diff  # positive cell_diff -> needs exceed own strength
    target.lit = True
    target.lit_batch = 1  # lit by an earlier batch, so foothold applies now
    target.z_sides["physics"] = "Newton"
    # impassable alternatives everywhere else on the rows the disc may see
    for cell in env.board:
        if cell is not target:
            cell.diff = 100.0
    disc = SimDisc(thinker, 2.0, row - 1)
    return env, disc, thinker, target, own


def test_genuine_merge_pays_weight_times_ordinal_squared_times_depth():
    env, disc, thinker, target, own = _rigged_merge_env(cell_diff=-0.5, row=1)
    # needs = own - 0.5 -> margin without foothold = +0.5: the pass is earned.
    reward_parts = {k: 0.0 for k in ("pass_cell", "depth", "crack", "merge", "fake_merge", "bottom", "win", "drop_cost", "stall_penalty", "pass_penalty")}
    events = env._simulate_disc(disc, [thinker], 2, reward_parts)
    merges = [e for e in events if e["type"] == "merge"]
    assert len(merges) == 1
    assert not any(e["type"] == "fake_merge" for e in events)
    expected = env.merge_weight * 1 * 1 * ((target.row + 1) / ROWS)
    assert reward_parts["merge"] == pytest.approx(expected)
    assert reward_parts["fake_merge"] == 0.0
    assert merges[0]["ordinal"] == 1
    assert merges[0]["margin_without_foothold"] >= 0.0


def test_merge_reward_is_quadratic_in_merge_count_and_linear_in_depth():
    env = PlinkoTrainingEnv(seed=2026, difficulty_scale=1.0, noise_scale=0.0, max_drops=12)
    env.reset(seed=5)
    thinker = _maths_thinker()
    paid = []
    for row, col in ((1, 1), (4, 1)):
        target = cell_at(env.board, col, row)
        target.diff = thinker.p[target.domain] - 0.5
        target.lit = True
        target.lit_batch = 1
        target.z_sides["physics"] = "Newton"
    for cell in env.board:
        if not cell.lit:
            cell.diff = 100.0
    # first merge at row 1
    reward_parts = {k: 0.0 for k in ("pass_cell", "depth", "crack", "merge", "fake_merge", "bottom", "win", "drop_cost", "stall_penalty", "pass_penalty")}
    env._simulate_disc(SimDisc(thinker, 2.0, 0), [thinker], 2, reward_parts)
    paid.append(reward_parts["merge"])
    # second merge at row 4: ordinal squared dominates the depth factor
    reward_parts2 = {k: 0.0 for k in reward_parts}
    env._simulate_disc(SimDisc(thinker, 2.0, 3), [thinker], 3, reward_parts2)
    paid.append(reward_parts2["merge"])
    first_expected = env.merge_weight * 1 * (2 / ROWS)
    second_expected = env.merge_weight * 4 * (5 / ROWS)
    assert paid[0] == pytest.approx(first_expected)
    assert paid[1] == pytest.approx(second_expected)
    assert paid[1] / paid[0] == pytest.approx((4 * 5) / (1 * 2))


def test_fake_merge_draws_penalty_not_reward_when_only_foothold_carries_the_pass():
    env, disc, thinker, target, own = _rigged_merge_env(cell_diff=+0.5, row=1)
    # needs = own + 0.5 -> margin without foothold = -0.5 (would crack), but
    # the +1.2 foothold of the already-lit cell carries the pass: a fake merge.
    reward_parts = {k: 0.0 for k in ("pass_cell", "depth", "crack", "merge", "fake_merge", "bottom", "win", "drop_cost", "stall_penalty", "pass_penalty")}
    events = env._simulate_disc(disc, [thinker], 2, reward_parts)
    fakes = [e for e in events if e["type"] == "fake_merge"]
    assert len(fakes) == 1
    assert not any(e["type"] == "merge" for e in events)
    expected = -env.fake_merge_weight * 1 * 1 * ((target.row + 1) / ROWS)
    assert reward_parts["fake_merge"] == pytest.approx(expected)
    assert reward_parts["merge"] == 0.0
    assert fakes[0]["margin_without_foothold"] < 0.0
    assert env.fake_merge_total == 1
    # board state stays truthful: the cell is converged even when the merge is fake
    assert "maths" in target.z_sides and "physics" in target.z_sides


def test_real_gameplay_merge_events_match_reward_parts_exactly():
    # property check on un-rigged play: every merge/fake_merge event's reward
    # contribution follows MERGE_W * ordinal^2 * (row+1)/ROWS with its sign.
    env = PlinkoTrainingEnv(seed=2026, difficulty_scale=0.45, max_drops=18, max_crew_size=2, noise_scale=0.25)
    env.reset(seed=101)
    merge_sum = 0.0
    fake_sum = 0.0
    seen = 0
    while env.path_cells is None and env.drops_used < env.max_drops:
        action = candidate_actions(env, 8, include_pass=False)[0]
        _, _, terminated, truncated, info = env.step(action)
        for ev in info["events"]:
            if ev["type"] in {"merge", "fake_merge"}:
                seen += 1
                mag = ev["ordinal"] ** 2 * ev["depth_factor"]
                assert ev["depth_factor"] == pytest.approx((ev["row"] + 1) / ROWS)
                if ev["type"] == "merge":
                    merge_sum += env.merge_weight * mag
                    assert ev["margin_without_foothold"] >= 0.0
                else:
                    fake_sum -= env.fake_merge_weight * mag
                    assert ev["margin_without_foothold"] < 0.0
        assert info["reward_parts"]["merge"] == pytest.approx(merge_sum)
        assert info["reward_parts"]["fake_merge"] == pytest.approx(fake_sum)
        if terminated or truncated:
            break


def test_mcts_returns_legal_reproducible_action_and_visit_receipt():
    def make():
        env = PlinkoTrainingEnv(seed=2026, difficulty_scale=0.8, max_drops=8)
        env.reset(seed=11)
        return env

    planner_a = MCTSPlanner(simulations=6, candidate_count=10, seed=17)
    planner_b = MCTSPlanner(simulations=6, candidate_count=10, seed=17)
    action_a, receipt_a = planner_a.search(make())
    action_b, receipt_b = planner_b.search(make())
    assert 0 <= action_a < make().action_space.n
    assert len(decode_action(action_a)) <= min(3, make().max_drops)
    assert action_a == action_b
    assert receipt_a["simulations"] == 6
    assert receipt_a["root_visits"] >= 6
    assert receipt_a["candidate_count"] == 10


def test_self_play_smoke_returns_league_metrics_and_reproducible_receipt():
    a = run_self_play_smoke(seed=23, iterations=2, episodes_per_iteration=1)
    b = run_self_play_smoke(seed=23, iterations=2, episodes_per_iteration=1)
    assert a == b
    assert a["iterations"] == 2
    assert a["episodes"] == 2
    assert "current_policy" in a["league"]
    assert "greedy_reference" in a["league"]
    assert "random_reference" in a["league"]
    assert math.isfinite(a["league"]["current_policy"]["mean_reward"])
    assert 0.0 <= a["league"]["current_policy"]["win_rate"] <= 1.0
    assert len(a["curriculum_receipt"]) == 2
    assert any(abs(w) > 1e-9 for w in a["weights"]), "smoke training must update the policy weights"


def test_clean_fall_failure_spends_disc_immediately_without_visual_hangup():
    env = PlinkoTrainingEnv(seed=2026, difficulty_scale=3.0, max_drops=2, fall_mode="clean_fall")
    env.reset(seed=5)
    _, _, _, _, info = env.step(encode_crew((3,)))
    crack_count = sum(ev["type"] == "crack" for ev in info["events"])
    spent = [ev for ev in info["events"] if ev["type"] == "spent"]
    assert crack_count == 1
    assert len(spent) == 1
    assert spent[0]["retries"] == 1


def test_canonical_board_is_nontrivial_but_solvable_for_reference_seeds():
    outcomes = []
    for seed in (1, 2, 3, 4, 5):
        env = PlinkoTrainingEnv(seed=seed, difficulty_scale=1.0, max_drops=1, max_crew_size=1)
        env.reset(seed=seed)
        _, _, terminated, truncated, info = env.step(encode_crew((0,)))
        outcomes.append(bool(info["path_connected"]))
    assert not all(outcomes), "one Galileo disc should not solve every canonical board"

    greedy_wins = 0
    for seed in (1, 2, 3, 4, 5):
        env = PlinkoTrainingEnv(seed=seed, difficulty_scale=1.0, max_drops=10, max_crew_size=3)
        env.reset(seed=seed)
        while env.path_cells is None and env.drops_used < env.max_drops:
            action = candidate_actions(env, 24, include_pass=False)[0]
            env.step(action)
        greedy_wins += int(env.path_cells is not None)
    assert greedy_wins >= 2, "canonical boards should still be solvable within the drop budget"


def test_candidate_actions_are_returned_in_heuristic_rank_order():
    env = PlinkoTrainingEnv(seed=2026, difficulty_scale=1.0, max_drops=10)
    env.reset(seed=1)
    actions = candidate_actions(env, 12, include_pass=False)
    targets = target_cells(env.board, env.deepest)
    scores = [score_action_against_targets(THINKERS, env.decode(a), targets, env.difficulty_scale) for a in actions]
    assert scores == sorted(scores, reverse=True)
    # candidates respect the drop budget
    for a in actions:
        assert len(env.decode(a)) <= min(env.max_crew_size, env.max_drops - env.drops_used)


def test_yett_disc_strengths_come_from_ledger_not_placeholder():
    yett = THINKERS[-1]
    assert yett.name == "R.W. Yett"
    assert yett.p == (0.0, 0.0, 0.0, 5.0, 6.0, 0.0)
    # z derived by the production rule from verified strengths only
    assert yett.z == pytest.approx(0.05)
    # primary is Symmetry — the disc enters over its verified E8 lattice work
    assert yett.primary == 4


def test_yett_ledger_marks_every_postulate_unscored_and_cites_receipts():
    import json
    ledger = json.load(open(plinko_training.YETT_LEDGER_PATH, encoding="utf-8"))
    total_postulated = sum(len(ledger["domains"][str(d)]["postulated"]) for d in range(6))
    assert total_postulated >= 1
    for d in range(6):
        for v in ledger["domains"][str(d)]["verified"]:
            assert v["receipt"] and v["target"], "verified entries must cite machine-check receipts"
            assert 0 <= v["verified_row"] <= 12
    # mechanical strength rule holds in the filed ledger
    for d in range(6):
        rows = [v["verified_row"] for v in ledger["domains"][str(d)]["verified"]]
        expected = round((max(rows) + 1) / 13 * 10) if rows else 0
        assert ledger["domains"][str(d)]["strength"] == expected


def test_postulate_blocked_fires_when_yett_cracks_inside_postulated_frontier_and_never_scores():
    env = PlinkoTrainingEnv(seed=2026, difficulty_scale=1.0, noise_scale=0.0, max_drops=6)
    env.reset(seed=5)
    yett = THINKERS[-1]
    target = cell_at(env.board, 0, 1)  # Motion domain
    assert target.domain == 0
    target.diff = 3.0  # needs 3.0 vs Yett's verified Motion strength of 0: certain crack
    for cell in env.board:
        if cell is not target and cell.row == 1:
            cell.diff = 100.0
    reward_parts = {k: 0.0 for k in ("pass_cell", "depth", "crack", "merge", "fake_merge", "bottom", "win", "drop_cost", "stall_penalty", "pass_penalty")}
    events = env._simulate_disc(SimDisc(yett, 1.0, 0), [yett], 1, reward_parts)
    blocked = [e for e in events if e["type"] == "postulate_blocked"]
    assert len(blocked) >= 1
    assert blocked[0]["domain"] == 0
    assert blocked[0]["scored"] is False
    assert "galaxy" in blocked[0]["claim"].lower() or "gravitation" in blocked[0]["target_concept"].lower()
    # the postulate changes nothing in the reward: only the crack/stall parts exist
    assert reward_parts["crack"] == pytest.approx(0.05)
    assert all(k not in reward_parts for k in ("postulate", "postulate_blocked"))


def test_postulates_never_enter_margin_arithmetic(monkeypatch):
    # god-mode guard: stripping every postulate from the ledger must leave
    # margins bit-identical — postulates are event annotations, never physics.
    def run_once():
        env = PlinkoTrainingEnv(seed=2026, difficulty_scale=1.0, noise_scale=0.0, max_drops=6)
        env.reset(seed=5)
        yett = THINKERS[-1]
        target = cell_at(env.board, 0, 1)
        target.diff = 3.0
        for cell in env.board:
            if cell is not target and cell.row == 1:
                cell.diff = 100.0
        rp = {k: 0.0 for k in ("pass_cell", "depth", "crack", "merge", "fake_merge", "bottom", "win", "drop_cost", "stall_penalty", "pass_penalty")}
        events = env._simulate_disc(SimDisc(yett, 1.0, 0), [yett], 1, rp)
        cracks = [e for e in events if e["type"] == "crack"]
        return cracks[0]["margin"], dict(rp)

    ledger_copy = plinko_training.YETT_LEDGER
    margin_with, rp_with = run_once()
    import copy as _copy
    stripped_ledger = _copy.deepcopy(ledger_copy)
    for d in range(6):
        stripped_ledger["domains"][str(d)]["postulated"] = []
    monkeypatch.setattr(plinko_training, "YETT_LEDGER", stripped_ledger)
    margin_without, rp_without = run_once()
    assert margin_with == pytest.approx(margin_without)
    assert rp_with == rp_without


def test_adjudication_converts_postulate_to_verified_by_mechanical_rule(tmp_path):
    import shutil
    src = plinko_training.YETT_LEDGER_PATH
    fixture = tmp_path / "ledger.json"
    shutil.copy(src, fixture)
    ledger = adjudicate_yett.load(fixture)
    before = ledger["domains"]["0"]["strength"]
    assert before == 0
    ledger = adjudicate_yett.adjudicate(ledger, 0, 0, "res-nova/FIXTURE_RECEIPT.md", 7)
    adjudicate_yett.save(ledger, fixture)
    reloaded = adjudicate_yett.load(fixture)
    assert reloaded["domains"]["0"]["strength"] == round((7 + 1) / 13 * 10) == 6
    assert len(reloaded["domains"]["0"]["postulated"]) == 0
    assert reloaded["domains"]["0"]["verified"][0]["receipt"] == "res-nova/FIXTURE_RECEIPT.md"
    assert reloaded["computed"]["verified_strengths"][0] == 6
    # conversion is impossible without a machine-check receipt
    with pytest.raises(ValueError):
        adjudicate_yett.adjudicate(reloaded, 2, 0, "", 5)


def test_yett_disc_playable_in_full_episode_without_special_casing():
    # the disc competes under exactly the same physics as the other 385:
    # it can be dropped, falls on verified strength, and episode receipts close.
    env = PlinkoTrainingEnv(seed=2026, difficulty_scale=0.45, max_drops=12, max_crew_size=2)
    env.reset(seed=42)
    yett_action = encode_crew((385,))
    obs, reward, terminated, truncated, info = env.step(yett_action)
    assert np.all(np.isfinite(obs))
    assert reward == pytest.approx(sum(info["reward_parts"].values()))
    assert env.thinker_drop_counts[385] == 1.0


def test_seeded_episode_trajectory_and_reward_reproducibility():
    # Two independent runs with the same explicit seed must produce identical
    # trajectories, observations, events, reward decompositions, and total reward.
    def run_episode(seed: int):
        env = PlinkoTrainingEnv(
            seed=seed,
            difficulty_scale=0.85,
            max_drops=10,
            max_crew_size=3,
            noise_scale=0.45,
        )
        obs, _ = env.reset(seed=seed)
        trace = []
        total_reward = 0.0
        while True:
            action = candidate_actions(env, 12, include_pass=False)[0]
            next_obs, reward, terminated, truncated, info = env.step(action)
            total_reward += reward
            trace.append((
                action,
                obs.tolist(),
                next_obs.tolist(),
                reward,
                dict(info["reward_parts"]),
                list(info["events"]),
                bool(terminated),
                bool(truncated),
            ))
            obs = next_obs
            if terminated or truncated:
                break
        return total_reward, trace

    total_a, trace_a = run_episode(2026)
    total_b, trace_b = run_episode(2026)
    assert len(trace_a) >= 1
    assert total_a == total_b
    assert trace_a == trace_b
