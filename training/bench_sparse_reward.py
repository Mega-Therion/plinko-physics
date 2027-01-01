"""Sparse-vs-shaped reward benchmark for the Plinko training environment.

Answers the spec §10 non-claim: "the sparse-reward performance of the
environment has not yet been benchmarked separately from shaped reward."

Design notes (read before interpreting the receipt):

- reward_mode changes ONLY the scalar reward and the exposed reward_parts.
  Observations, action masks, transitions, events, and termination are
  bit-identical across modes for the same seed and action sequence
  (verifier check V3; pytest test_sparse_and_shaped_modes_share_identical_dynamics).
  Memoryless policies (greedy, random, the trained linear smoke policy)
  therefore produce IDENTICAL trajectories under both modes — their
  win_rate / mean_depth / mean_drops are expected to match exactly, and
  only mean_reward differs. That identity is itself a receipt finding.
- The one reward-sensitive policy in this benchmark is MCTS: its rollouts
  sum environment reward, so sparse reward genuinely changes its search.
  MCTS is run only on the frontier-adjudication stage (the single stage
  where win rate is not saturated at 1.0 for every policy) using the
  vectorized candidate_actions_fast generator so the run fits the time
  budget; the planner, env dynamics, and seeds are otherwise unchanged.
- mean_reward is NOT comparable across modes: shaped reward sums ten
  components while sparse pays only the +5.0 terminal win. The skill
  metrics are win_rate, mean_depth, and mean_drops, reported per mode.
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np

from plinko_training import (
    Curriculum,
    MCTSPlanner,
    PlinkoTrainingEnv,
    candidate_actions_fast,
)
from train_selfplay import (
    LinearPreferencePolicy,
    greedy_action,
    make_env,
    rollout_greedy_episode,
    rollout_policy_episode,
    rollout_random_episode,
    run_self_play_smoke,
    summarize,
)

REFERENCE_POLICIES = ("greedy_reference", "random_reference", "current_policy")


def rollout_mcts(env: PlinkoTrainingEnv, planner: MCTSPlanner) -> dict:
    """League-style episode rollout driven by MCTSPlanner.search.

    Also accumulates info["shaped_reward"] when present (sparse mode) so the
    receipt shows what the identical trajectory would have earned under the
    shaped decomposition."""
    total = 0.0
    shaped_total = 0.0
    saw_shaped = False
    steps = 0
    root_visits = []
    while env.path_cells is None and env.drops_used < env.max_drops:
        action, receipt = planner.search(env)
        _, reward, terminated, truncated, info = env.step(action)
        total += reward
        if "shaped_reward" in info:
            shaped_total += float(info["shaped_reward"])
            saw_shaped = True
        steps += 1
        root_visits.append(receipt["root_visits"])
        if terminated or truncated:
            break
    row = {
        "reward": float(total),
        "win": env.path_cells is not None,
        "depth": max(0, env.deepest + 1),
        "drops": env.drops_used,
        "steps": steps,
        "mean_root_visits": float(np.mean(root_visits)) if root_visits else 0.0,
    }
    if saw_shaped:
        row["shaped_reward_equivalent"] = shaped_total
    return row


def greedy_trace(env: PlinkoTrainingEnv) -> list[tuple]:
    """Per-step (obs, action, event types, terminated, truncated) trace —
    reward-free, so it is comparable across reward modes."""
    rows = []
    while env.path_cells is None and env.drops_used < env.max_drops:
        action = greedy_action(env)
        obs, _, terminated, truncated, info = env.step(action)
        rows.append((obs.tolist(), action, [ev["type"] for ev in info["events"]], bool(terminated), bool(truncated)))
        if terminated or truncated:
            break
    return rows


def run_policy(policy: str, env: PlinkoTrainingEnv, eval_seed: int, policy_weights) -> dict:
    if policy == "greedy_reference":
        return rollout_greedy_episode(env)
    if policy == "random_reference":
        return rollout_random_episode(env, eval_seed + 91)
    if policy == "current_policy":
        return rollout_policy_episode(env, LinearPreferencePolicy(policy_weights.copy()), eval_seed + 17, train=False)
    raise ValueError(f"unknown policy {policy}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--eval-count", type=int, default=3, help="eval_seed(0..eval-count-1) per stage")
    parser.add_argument("--mcts-stage-index", type=int, default=4, help="curriculum stage index for the MCTS subset")
    parser.add_argument("--mcts-eval-count", type=int, default=2, help="eval seeds used for the MCTS subset")
    parser.add_argument("--mcts-simulations", type=int, default=48)
    parser.add_argument("--mcts-candidates", type=int, default=24)
    parser.add_argument("--mcts-rollout-depth", type=int, default=8)
    parser.add_argument("--output", default=str(Path(__file__).resolve().parent / "sparse_reward_receipt.json"))
    args = parser.parse_args()

    curriculum = Curriculum(seed=args.seed)
    eval_seeds = [curriculum.eval_seed(i) for i in range(args.eval_count)]
    mcts_seeds = eval_seeds[: args.mcts_eval_count]

    # current_policy = the smoke-trained linear league policy (same weights
    # train_selfplay produces), trained under shaped reward as in the league.
    smoke = run_self_play_smoke(seed=args.seed, iterations=3, episodes_per_iteration=2)
    policy_weights = np.asarray(smoke["weights"], dtype=np.float64)

    started = time.time()
    results: dict[str, dict] = {}
    timings: dict[str, float] = {}
    for mode in ("shaped", "sparse"):
        mode_started = time.time()
        mode_results: dict[str, dict] = {}
        for stage in curriculum.stages:
            stage_results: dict[str, dict] = {}
            for policy in REFERENCE_POLICIES:
                rows = []
                for eval_seed in eval_seeds:
                    env = make_env(eval_seed, stage, reward_mode=mode)
                    rows.append(run_policy(policy, env, eval_seed, policy_weights))
                stage_results[policy] = summarize(rows)
                stage_results[policy]["episode_rows"] = [
                    {"eval_seed": s, **row} for s, row in zip(eval_seeds, rows)
                ]
            mode_results[stage.name] = stage_results
        results[mode] = mode_results
        timings[mode] = round(time.time() - mode_started, 3)

    # MCTS subset: only the frontier-adjudication stage, where reference win
    # rates are not saturated. The planner consumes reward, so this is the
    # policy whose behavior genuinely differs across reward modes.
    mcts_stage = curriculum.stages[args.mcts_stage_index]
    planner = MCTSPlanner(
        simulations=args.mcts_simulations,
        candidate_count=args.mcts_candidates,
        seed=args.seed,
        rollout_depth=args.mcts_rollout_depth,
        candidate_fn=candidate_actions_fast,
    )
    mcts_started = time.time()
    mcts_results: dict[str, dict] = {}
    for mode in ("shaped", "sparse"):
        rows = []
        for eval_seed in mcts_seeds:
            env = make_env(eval_seed, mcts_stage, reward_mode=mode)
            rows.append(rollout_mcts(env, planner))
        summary = summarize(rows)
        summary["episode_rows"] = [
            {"eval_seed": s, **row} for s, row in zip(mcts_seeds, rows)
        ]
        mcts_results[mode] = summary
    timings["mcts_subset"] = round(time.time() - mcts_started, 3)

    # Trajectory-identity probe: reward_mode must not change dynamics. Run the
    # greedy reference on the hardest stage's first eval seed under both modes
    # and require bit-identical observation/action/event/termination traces.
    identity_stage = curriculum.stages[-1]
    identity_seed = eval_seeds[0]
    trace_shaped = greedy_trace(make_env(identity_seed, identity_stage, reward_mode="shaped"))
    trace_sparse = greedy_trace(make_env(identity_seed, identity_stage, reward_mode="sparse"))
    trajectory_identity = {
        "stage": identity_stage.name,
        "eval_seed": identity_seed,
        "policy": "greedy_reference",
        "identical": trace_shaped == trace_sparse,
        "steps": len(trace_shaped),
    }

    receipt = {
        "receipt": "sparse_reward_benchmark",
        "version": "v4",
        "date": "2026-12-27",
        "author": "devin_cli",
        "seed": args.seed,
        "eval_seed_formula": "curriculum_seed + 1009*(i+1)",
        "eval_seeds": eval_seeds,
        "mcts_eval_seeds": mcts_seeds,
        "curriculum_stages": [s.name for s in curriculum.stages],
        "policies": {
            "greedy_reference": "argmax score_action_against_targets over candidate_actions(count=24)",
            "random_reference": "uniform legal action via sample_legal_action",
            "current_policy": "linear smoke policy trained by run_self_play_smoke(seed,3,2) under shaped reward",
            "mcts_planner": f"UCB MCTS simulations={args.mcts_simulations} candidates={args.mcts_candidates} rollout_depth={args.mcts_rollout_depth} candidate_fn=candidate_actions_fast, stage='{mcts_stage.name}' only",
        },
        "reward_modes": {
            "shaped": "all ten reward_parts components summed (unchanged v3 behavior)",
            "sparse": "only reward_parts['win'] (+5.0 terminal) is paid/exposed; shaped_reward reported per step for audit",
        },
        "metrics_note": "mean_reward is NOT comparable across modes (ten shaped components vs one sparse component). Skill metrics are win_rate, mean_depth, mean_drops.",
        "trajectory_identity_note": "reward_mode does not alter observations, masks, transitions, events, or termination; memoryless policies produce identical trajectories in both modes (only MCTS, which consumes reward in rollouts, can diverge).",
        "trajectory_identity_check": trajectory_identity,
        "results": results,
        "mcts_subset": {
            "stage": mcts_stage.name,
            "stage_params": {
                "difficulty_scale": mcts_stage.difficulty_scale,
                "max_crew_size": mcts_stage.max_crew_size,
                "max_drops": mcts_stage.max_drops,
                "noise_scale": mcts_stage.noise_scale,
            },
            "by_mode": mcts_results,
        },
        "timings_seconds": timings,
        "total_seconds": round(time.time() - started, 3),
    }
    text = json.dumps(receipt, indent=2, sort_keys=True) + "\n"
    out = Path(args.output)
    out.write_text(text, encoding="utf-8")
    print(text)
    print(f"wrote {out}", file=__import__("sys").stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
