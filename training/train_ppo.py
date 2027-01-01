"""Stable-Baselines3 PPO trainer for the Plinko training environment.

Scope honesty (spec §6 already sanctions swapping the linear policy for PPO
"without changing the environment contract"; this file is that swap, with the
candidate restriction made explicit):

- The env action space is Discrete(9,585,732) at roster 386. PPO cannot have
  a raw head over that. CandidateRestrictedEnv (ppo_wrapper.py) restricts
  the agent to the top-K anchor-then-compose heuristic candidates plus pass —
  a Discrete(K+1) space. This is a *candidate-restricted* policy: it learns
  which ranked candidate to prefer given the board observation, not arbitrary
  crews. K = 64, anchor_count = 64 (padding-free by construction).
- Training reward defaults to the SHAPED decomposition (the production
  signal); `--reward-mode sparse` selects terminal-win-only reward for the
  sparse-PPO experiment. Evaluation league members use the same reward mode
  so mean_reward stays comparable across policies; win_rate/depth/drops are
  reward-mode-invariant and reported either way.
- Curriculum stage: index 3, "canonical board" (difficulty 1.0, crew <= 3,
  drop budget 10, noise 0.5) — the reference production difficulty. Chosen
  over the easier mid stages because it is the difficulty the shipped game
  actually poses; a policy that cannot compete here has not learned the game.
- Training episode seeds come from the wrapper's own deterministic stream
  (Random(seed)), disjoint from the curriculum eval_seed stream
  (2026 + 1009*(i+1)) used for all reported evaluation.

Evaluation is seed-matched against greedy_reference and random_reference on
held-out eval seeds under shaped reward, across all five curriculum stages —
same league format as train_selfplay.py.
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np

from plinko_training import Curriculum
from ppo_wrapper import CandidateRestrictedEnv
from train_selfplay import (
    make_env,
    rollout_greedy_episode,
    rollout_random_episode,
    summarize,
)


def build_wrapped_env(stage, seed: int, n_candidates: int, reward_mode: str = "shaped") -> CandidateRestrictedEnv:
    base = make_env(seed, stage, reward_mode=reward_mode)
    return CandidateRestrictedEnv(base, n_candidates=n_candidates, seed=seed)


def rollout_ppo_episode(model, stage, eval_seed: int, n_candidates: int, reward_mode: str = "shaped") -> dict:
    env = build_wrapped_env(stage, eval_seed, n_candidates, reward_mode=reward_mode)
    obs, _ = env.reset(seed=eval_seed)
    total = 0.0
    steps = 0
    while True:
        action, _ = model.predict(obs, deterministic=True)
        obs, reward, terminated, truncated, _ = env.step(int(np.asarray(action).reshape(-1)[0]))
        total += float(reward)
        steps += 1
        if terminated or truncated:
            break
    return {
        "reward": total,
        "win": env.env.path_cells is not None,
        "depth": max(0, env.env.deepest + 1),
        "drops": env.env.drops_used,
        "steps": steps,
    }


def evaluate_league(model, curriculum: Curriculum, eval_seeds: list[int], n_candidates: int, reward_mode: str = "shaped") -> dict:
    league: dict[str, dict] = {}
    for stage in curriculum.stages:
        stage_league: dict[str, list[dict]] = {"ppo_candidate_restricted": [], "greedy_reference": [], "random_reference": []}
        for eval_seed in eval_seeds:
            stage_league["ppo_candidate_restricted"].append(rollout_ppo_episode(model, stage, eval_seed, n_candidates, reward_mode=reward_mode))
            stage_league["greedy_reference"].append(rollout_greedy_episode(make_env(eval_seed, stage, reward_mode=reward_mode)))
            stage_league["random_reference"].append(rollout_random_episode(make_env(eval_seed, stage, reward_mode=reward_mode), eval_seed + 91))
        league[stage.name] = {name: summarize(rows) for name, rows in stage_league.items()}
        league[stage.name]["ppo_candidate_restricted"]["episodes"] = stage_league["ppo_candidate_restricted"]
    return league


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--stage-index", type=int, default=3, help="curriculum stage index to train on")
    parser.add_argument("--n-candidates", type=int, default=64)
    parser.add_argument("--total-timesteps", type=int, default=32768)
    parser.add_argument("--n-steps", type=int, default=256)
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--n-epochs", type=int, default=2)
    parser.add_argument("--learning-rate", type=float, default=3e-4)
    parser.add_argument("--gamma", type=float, default=0.99)
    parser.add_argument("--ent-coef", type=float, default=0.01)
    parser.add_argument("--eval-count", type=int, default=3)
    parser.add_argument("--reward-mode", choices=["shaped", "sparse"], default="shaped")
    parser.add_argument("--output", default=str(Path(__file__).resolve().parent / "ppo_receipt.json"))
    args = parser.parse_args()

    import stable_baselines3  # deferred: torch import is heavy
    from stable_baselines3 import PPO

    curriculum = Curriculum(seed=args.seed)
    stage = curriculum.stages[args.stage_index]
    eval_seeds = [curriculum.eval_seed(i) for i in range(args.eval_count)]

    train_env = build_wrapped_env(stage, seed=910000 + args.seed, n_candidates=args.n_candidates, reward_mode=args.reward_mode)

    started = time.time()
    model = PPO(
        "MlpPolicy",
        train_env,
        n_steps=args.n_steps,
        batch_size=args.batch_size,
        n_epochs=args.n_epochs,
        learning_rate=args.learning_rate,
        gamma=args.gamma,
        ent_coef=args.ent_coef,
        seed=args.seed,
        verbose=1,
        tensorboard_log=None,
    )
    model.learn(total_timesteps=args.total_timesteps)
    train_seconds = time.time() - started
    timesteps = int(model.num_timesteps)
    timesteps_per_sec = timesteps / train_seconds if train_seconds > 0 else 0.0

    eval_started = time.time()
    league = evaluate_league(model, curriculum, eval_seeds, args.n_candidates, reward_mode=args.reward_mode)
    eval_seconds = time.time() - eval_started

    trained_stage = league[stage.name]
    receipt = {
        "receipt": "ppo_candidate_restricted_agent",
        "version": "v4",
        "date": __import__("datetime").date.today().isoformat(),
        "author": "devin_cli",
        "algorithm": f"Stable-Baselines3 PPO {stable_baselines3.__version__} (MlpPolicy, CPU torch)",
        "scope": (
            f"candidate-restricted policy: Discrete({args.n_candidates + 1}) over the top-{args.n_candidates} "
            "anchor-then-compose heuristic candidates plus pass (candidate_actions_fast, anchor_count="
            f"{args.n_candidates}). NOT full action-space PPO over the 9,585,732-action space."
        ),
        "train_config": {
            "seed": args.seed,
            "stage_index": args.stage_index,
            "stage": stage.name,
            "stage_params": {
                "difficulty_scale": stage.difficulty_scale,
                "max_crew_size": stage.max_crew_size,
                "max_drops": stage.max_drops,
                "noise_scale": stage.noise_scale,
            },
            "stage_choice_reason": "canonical board (difficulty 1.0) is the reference production difficulty; mid stages were rejected as too easy to discriminate policy quality",
            "reward_mode": args.reward_mode,
            "n_candidates": args.n_candidates,
            "total_timesteps": args.total_timesteps,
            "actual_timesteps": timesteps,
            "n_steps": args.n_steps,
            "batch_size": args.batch_size,
            "n_epochs": args.n_epochs,
            "learning_rate": args.learning_rate,
            "gamma": args.gamma,
            "ent_coef": args.ent_coef,
            "train_episode_seed_stream": "wrapper Random(910000+seed) -> pseudo-random episode seeds, independent of the eval_seed(i)=seed+1009(i+1) formula",
        },
        "training_wall_clock": {
            "seconds": round(train_seconds, 3),
            "timesteps_per_second": round(timesteps_per_sec, 2),
        },
        "evaluation": {
            "reward_mode": args.reward_mode,
            "eval_seed_formula": "curriculum_seed + 1009*(i+1)",
            "eval_seeds": eval_seeds,
            "stages": league,
            "eval_seconds": round(eval_seconds, 3),
        },
        "trained_stage_summary": trained_stage,
    }
    text = json.dumps(receipt, indent=2, sort_keys=True) + "\n"
    out = Path(args.output)
    out.write_text(text, encoding="utf-8")
    print(text)
    print(f"wrote {out}", file=__import__("sys").stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
