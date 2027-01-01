"""Self-play league and smoke-training loop for the Plinko training game."""

from __future__ import annotations

import argparse
import json
import random
from dataclasses import dataclass

import numpy as np

from plinko_training import (
    THINKERS,
    Curriculum,
    CurriculumStage,
    PlinkoTrainingEnv,
    candidate_actions,
    sample_legal_action,
    score_action_against_targets,
    target_cells,
)

FEATURE_COUNT = 8


def action_features(env: PlinkoTrainingEnv, action: int) -> np.ndarray:
    crew = env.decode(action)
    targets = target_cells(env.board, env.deepest)
    if not crew:
        return np.asarray([1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0], dtype=np.float64)
    thinkers = [THINKERS[i] for i in crew]
    target_domains = sorted({c.domain for c in targets})
    coverage = sum(any(t.primary == d or t.p[d] >= 7 for t in thinkers) for d in target_domains) / max(1, len(target_domains))
    frontier_scores = []
    for cell in targets:
        frontier_scores.append(max(t.p[cell.domain] for t in thinkers) - cell.effective_difficulty(env.difficulty_scale))
    frontier_fit = max(frontier_scores) / 10.0 if frontier_scores else 0.0
    complement = 0.0
    if len(thinkers) > 1:
        for d in range(6):
            vals = [t.p[d] for t in thinkers]
            complement += max(vals) - min(vals)
        complement /= 30.0
    zmix = 1.0 if any(t.z < 0 for t in thinkers) and any(t.z >= 0 for t in thinkers) else 0.0
    novelty = np.mean([1.0 if env.thinker_drop_counts[i] == 0 else 0.0 for i in crew])
    size = len(crew) / max(1, env.max_crew_size)
    return np.asarray([1.0, size, coverage, frontier_fit, complement, zmix, novelty, 0.0], dtype=np.float64)


def softmax(scores: np.ndarray) -> np.ndarray:
    x = scores - np.max(scores)
    e = np.exp(x)
    return e / np.sum(e)


@dataclass
class LinearPreferencePolicy:
    weights: np.ndarray

    @classmethod
    def initial(cls) -> "LinearPreferencePolicy":
        return cls(np.zeros(FEATURE_COUNT, dtype=np.float64))

    def probabilities(self, env: PlinkoTrainingEnv, candidates: list[int]) -> np.ndarray:
        feats = np.stack([action_features(env, a) for a in candidates])
        return softmax(feats @ self.weights)

    def choose(self, env: PlinkoTrainingEnv, rng: random.Random, exploration: float = 0.10) -> tuple[int, list[int], np.ndarray, np.ndarray]:
        candidates = candidate_actions(env, 24, include_pass=False)
        feats = np.stack([action_features(env, a) for a in candidates])
        probs = softmax(feats @ self.weights)
        probs = (1.0 - exploration) * probs + exploration / len(probs)
        pos = rng.choices(range(len(candidates)), weights=probs.tolist(), k=1)[0]
        return candidates[pos], candidates, feats, probs

    def update(self, trajectory: list[dict], learning_rate: float = 0.05, gamma: float = 0.96) -> None:
        returns = []
        acc = 0.0
        for step in reversed(trajectory):
            acc = step["reward"] + gamma * acc
            returns.append(acc)
        returns = list(reversed(returns))
        arr = np.asarray(returns, dtype=np.float64) / 10.0
        for step, advantage in zip(trajectory, arr):
            feats = step["features"]
            probs = step["probs"]
            pos = step["candidate_pos"]
            mean_feature = np.sum(feats * probs[:, None], axis=0)
            grad = feats[pos] - mean_feature
            self.weights += learning_rate * float(advantage) * grad
            self.weights = np.clip(self.weights, -4.0, 4.0)


def make_env(seed: int, stage: CurriculumStage, reward_mode: str = "shaped") -> PlinkoTrainingEnv:
    env = PlinkoTrainingEnv(
        seed=seed,
        max_drops=stage.max_drops,
        max_crew_size=stage.max_crew_size,
        fall_mode="clean_fall",
        difficulty_scale=stage.difficulty_scale,
        noise_scale=stage.noise_scale,
        reward_mode=reward_mode,
    )
    env.reset(seed=seed)
    return env


def rollout_policy_episode(env: PlinkoTrainingEnv, policy: LinearPreferencePolicy, seed: int, train: bool = False) -> dict:
    rng = random.Random(seed)
    trajectory = []
    total = 0.0
    while env.path_cells is None and env.drops_used < env.max_drops:
        action, candidates, feats, probs = policy.choose(env, rng, exploration=0.10 if train else 0.0)
        pos = candidates.index(action)
        _, reward, terminated, truncated, _ = env.step(action)
        total += reward
        trajectory.append({"action": action, "candidate_pos": pos, "candidates": candidates, "features": feats, "probs": probs, "reward": reward})
        if terminated or truncated:
            break
    if train:
        policy.update(trajectory)
    return {
        "reward": float(total),
        "win": env.path_cells is not None,
        "depth": max(0, env.deepest + 1),
        "drops": env.drops_used,
        "steps": len(trajectory),
    }


def greedy_action(env: PlinkoTrainingEnv) -> int:
    candidates = candidate_actions(env, 24, include_pass=False)
    targets = target_cells(env.board, env.deepest)
    return max(candidates, key=lambda a: score_action_against_targets(THINKERS, env.decode(a), targets, env.difficulty_scale))


def rollout_greedy_episode(env: PlinkoTrainingEnv) -> dict:
    total = 0.0
    steps = 0
    while env.path_cells is None and env.drops_used < env.max_drops:
        _, reward, terminated, truncated, _ = env.step(greedy_action(env))
        total += reward
        steps += 1
        if terminated or truncated:
            break
    return {"reward": float(total), "win": env.path_cells is not None, "depth": max(0, env.deepest + 1), "drops": env.drops_used, "steps": steps}


def rollout_random_episode(env: PlinkoTrainingEnv, seed: int) -> dict:
    rng = random.Random(seed)
    total = 0.0
    steps = 0
    while env.path_cells is None and env.drops_used < env.max_drops:
        _, reward, terminated, truncated, _ = env.step(sample_legal_action(env, rng, include_pass=False))
        total += reward
        steps += 1
        if terminated or truncated:
            break
    return {"reward": float(total), "win": env.path_cells is not None, "depth": max(0, env.deepest + 1), "drops": env.drops_used, "steps": steps}


def summarize(rows: list[dict]) -> dict:
    return {
        "episodes": len(rows),
        "mean_reward": float(np.mean([r["reward"] for r in rows])) if rows else 0.0,
        "win_rate": float(np.mean([1.0 if r["win"] else 0.0 for r in rows])) if rows else 0.0,
        "mean_depth": float(np.mean([r["depth"] for r in rows])) if rows else 0.0,
        "mean_drops": float(np.mean([r["drops"] for r in rows])) if rows else 0.0,
    }


def evaluate_population(policy: LinearPreferencePolicy, snapshots: list[np.ndarray], stage: CurriculumStage, eval_seeds: list[int]) -> tuple[dict, list[dict]]:
    league_rows = {"current_policy": [], "greedy_reference": [], "random_reference": []}
    for seed in eval_seeds:
        league_rows["current_policy"].append(rollout_policy_episode(make_env(seed, stage), LinearPreferencePolicy(policy.weights.copy()), seed + 17, train=False))
        league_rows["greedy_reference"].append(rollout_greedy_episode(make_env(seed, stage)))
        league_rows["random_reference"].append(rollout_random_episode(make_env(seed, stage), seed + 91))
    league = {name: summarize(rows) for name, rows in league_rows.items()}
    matches = []
    current_mean = league["current_policy"]["mean_reward"]
    for i, weights in enumerate(snapshots):
        rows = []
        frozen = LinearPreferencePolicy(weights.copy())
        for seed in eval_seeds:
            rows.append(rollout_policy_episode(make_env(seed, stage), frozen, seed + 1000 + i, train=False))
        frozen_mean = summarize(rows)["mean_reward"]
        matches.append({
            "opponent": f"frozen_snapshot_{i}",
            "current_mean_reward": current_mean,
            "opponent_mean_reward": frozen_mean,
            "current_minus_opponent": current_mean - frozen_mean,
        })
    return league, matches


def run_self_play_smoke(seed: int = 2026, iterations: int = 3, episodes_per_iteration: int = 2) -> dict:
    if iterations < 1 or episodes_per_iteration < 1:
        raise ValueError("iterations and episodes_per_iteration must be positive")
    curriculum = Curriculum(seed=seed)
    policy = LinearPreferencePolicy.initial()
    snapshots: list[np.ndarray] = []
    rng = random.Random(seed)
    curriculum_receipt = []
    league = {}
    matches = []
    episodes = 0
    for iteration in range(iterations):
        stage = curriculum.stage_for_iteration(min(iteration, curriculum.length - 1))
        train_rows = []
        for ep in range(episodes_per_iteration):
            ep_seed = seed + 101 * iteration + 13 * ep
            env = make_env(ep_seed, stage)
            row = rollout_policy_episode(env, policy, rng.randrange(1, 2**31 - 1), train=True)
            train_rows.append(row)
            episodes += 1
        snapshots.append(policy.weights.copy())
        eval_seeds = [curriculum.eval_seed(iteration), curriculum.eval_seed(iteration + 1)]
        league, matches = evaluate_population(policy, snapshots[:-1], stage, eval_seeds)
        curriculum_receipt.append({
            "iteration": iteration,
            "stage": stage.name,
            "difficulty_scale": stage.difficulty_scale,
            "max_crew_size": stage.max_crew_size,
            "train": summarize(train_rows),
            "eval_seeds": eval_seeds,
        })
    return {
        "seed": seed,
        "iterations": iterations,
        "episodes": episodes,
        "league": league,
        "self_play_matches": matches,
        "curriculum_receipt": curriculum_receipt,
        "weights": [float(x) for x in policy.weights],
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--iterations", type=int, default=3)
    parser.add_argument("--episodes-per-iteration", type=int, default=2)
    parser.add_argument("--output", default="")
    args = parser.parse_args()
    receipt = run_self_play_smoke(args.seed, args.iterations, args.episodes_per_iteration)
    text = json.dumps(receipt, indent=2, sort_keys=True) + "\n"
    if args.output:
        with open(args.output, "w", encoding="utf-8") as f:
            f.write(text)
    print(text, end="")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
