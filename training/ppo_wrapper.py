"""Candidate-restricted action wrapper for PPO training on PlinkoTrainingEnv.

The environment's action space is Discrete(9,585,732) at roster 386 — a raw
PPO head over that space is infeasible. Per spec §1.3/§5 the sanctioned
approach is anchor-then-compose candidate generation: this wrapper restricts
the agent to the top-K heuristic candidates plus the pass action.

Honest scope note: this is a *candidate-restricted* policy. The agent learns
a preference over the ranked candidate list (which frontier crew, at which
heuristic rank, versus passing) conditioned on the board observation — it
does NOT learn to propose arbitrary crews outside the generator's top-K.
The underlying env contract (observation, mask, transitions, termination) is
untouched; the wrapper only narrows which legal env actions are reachable.

Action layout: Discrete(K + 1). Indices 0..K-1 select the K candidates in
heuristic rank order; index K is pass (real env action 0). With
anchor_count >= K the generator always returns exactly K crew candidates
while the drop budget allows crews, so no padding is needed; a defensive
pad aliases the last candidate if a custom candidate_fn returns fewer.
"""

from __future__ import annotations

import random

import gymnasium as gym
from gymnasium import spaces

from plinko_training import PlinkoTrainingEnv, candidate_actions_fast


class CandidateRestrictedEnv(gym.Wrapper):
    """Gymnasium wrapper mapping Discrete(K+1) onto top-K env actions + pass."""

    def __init__(
        self,
        env: PlinkoTrainingEnv,
        n_candidates: int = 64,
        anchor_count: int | None = None,
        candidate_fn=None,
        seed: int = 0,
    ) -> None:
        super().__init__(env)
        self.n_candidates = int(n_candidates)
        self.anchor_count = int(anchor_count) if anchor_count is not None else self.n_candidates
        if self.anchor_count < self.n_candidates:
            raise ValueError("anchor_count must be >= n_candidates so the candidate list is never padded")
        self.candidate_fn = candidate_fn if candidate_fn is not None else candidate_actions_fast
        self.seed = int(seed)
        # deterministic episode-seed stream: PlinkoTrainingEnv resets to its
        # base_seed when reset(seed=None), which would replay one board forever.
        self._episode_rng = random.Random(self.seed)
        # index K is pass; 0..K-1 are candidate slots in heuristic rank order
        self.action_space = spaces.Discrete(self.n_candidates + 1)
        self.observation_space = env.observation_space

    @property
    def pass_index(self) -> int:
        return self.n_candidates

    def _candidate_list(self) -> list[int]:
        cands = list(self.candidate_fn(self.env, self.n_candidates, include_pass=False, anchor_count=self.anchor_count))
        while len(cands) < self.n_candidates:
            cands.append(cands[-1] if cands else 0)
        return cands[: self.n_candidates]

    def reset(self, *, seed: int | None = None, options: dict | None = None):
        if seed is None:
            seed = self._episode_rng.randrange(1, 2**31 - 1)
        return self.env.reset(seed=seed, options=options)

    def step(self, action):
        action = int(action)
        if action == self.pass_index:
            real_action = 0
            n_cands = 0
        elif 0 <= action < self.n_candidates:
            cands = self._candidate_list()
            real_action = cands[action]
            n_cands = len(cands)
        else:
            raise ValueError(f"wrapper action {action} out of range [0, {self.n_candidates}]")
        obs, reward, terminated, truncated, info = self.env.step(real_action)
        info["wrapper_action"] = action
        info["real_action"] = int(real_action)
        info["n_candidates"] = n_cands
        return obs, reward, terminated, truncated, info
