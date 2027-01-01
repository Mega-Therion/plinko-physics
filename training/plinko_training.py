"""Executable reference model for the Plinko training game — v2 (BLK-4019/4020).

Canonical shape: a finite-horizon, single-controller Markov decision process
over combinatorial crew-drop actions, with model-based MCTS planning and
league-style self-play. The board rules reproduce the observable state logic of
the production chat-matrix export; the clean-fall mode is the BLK-4013 training
target and is kept separate from the legacy hung-up regression mode.

v2 changes against the BLK-4015 filing, per the BLK-4020 fix list:
  1. Roster is the full production 385 discs (extracted verbatim from
     Mega-Therion/plinko-physics public/chat-matrix.html) plus R.W. Yett as the
     386th disc. Action indices are computed lazily in the combinatorial number
     system — the crew catalogue is never materialised (9,585,732 actions at
     max crew size 3).
  2. Merge reward is no longer flat: a genuine merge at row r that brings the
     episode's converged-cell count to n pays MERGE_W * n^2 * (r+1)/ROWS.
  3. Fake-merge penalty: a merge whose second-side pass only succeeded because
     of the foothold bonus (margin minus foothold < 0 — the disc would have
     cracked the peg on its own strength plus crew synergy) pays
     -FAKE_MERGE_W * n^2 * (r+1)/ROWS instead of the merge reward.

v4 additions (2026-12-27, devin/training-sparse-ppo):
  4. reward_mode="sparse" pays only the terminal win component; every shaped
     component is still accounted internally and reported as shaped_reward.
  5. candidate_actions_fast is a vectorized numpy equivalent of
     candidate_actions — same anchor-then-compose heuristic and scoring rule,
     fast enough for per-step use inside learned-policy training.
"""

from __future__ import annotations

import copy
import itertools
import json
import math
import random
from collections import deque
from dataclasses import dataclass, field
from math import comb
from pathlib import Path
from typing import Iterable, Sequence

import gymnasium as gym
import numpy as np
from gymnasium import spaces

ROWS = 13
COLS = 6
N_DOMAINS = 6
X_ORDER = [0, 1, 2, 5, 4, 3]

MERGE_W = 0.5
FAKE_MERGE_W = 0.5

REWARD_PART_KEYS = (
    "pass_cell", "depth", "crack", "merge", "fake_merge",
    "bottom", "win", "drop_cost", "stall_penalty", "pass_penalty",
)
# Sparse mode exposes only the terminal win component. Pass and budget
# exhaustion both pay exactly 0 — under sparse reward, failure is failure
# regardless of how the episode ends.
SPARSE_REWARD_KEYS = ("win",)

DOMAINS = [
    {"name": "Motion & Gravity", "short": "Motion", "color": "#e8930c", "z": 0.85},
    {"name": "Light & Fields", "short": "Light", "color": "#17a2b8", "z": 0.8},
    {"name": "Space & Time", "short": "Space·Time", "color": "#8b6ff0", "z": 0.35},
    {"name": "Number & Pattern", "short": "Number", "color": "#2fa866", "z": -0.9},
    {"name": "Symmetry & Structure", "short": "Symmetry", "color": "#e0528f", "z": -0.65},
    {"name": "Chance & Heat", "short": "Chance", "color": "#f0643c", "z": 0.15},
]

CONCEPTS = [
    ["Falling bodies", "Inertia", "Projectile arcs", "Orbits", "Momentum", "Pendulums", "Least action", "Gravitation", "Tides & precession", "Three-body chaos", "Geodesics", "Gravitational waves", "Quantum gravity"],
    ["Shadows & rays", "Refraction", "Spectra", "Interference", "Electromagnetism", "Field lines", "Radiation pressure", "Photoelectric effect", "Lasers", "Quantum electrodynamics", "Gauge fields", "Vacuum fluctuations", "Unified field"],
    ["Geometry of place", "Coordinates", "Relativity of motion", "Curved space", "Time dilation", "Horizons", "Cosmology", "Expansion", "Singularities", "Wormholes", "Arrow of time", "Spacetime foam", "Emergent time"],
    ["Counting", "Primes", "Fractions & ratios", "Infinite series", "Partitions", "Modular forms", "Zeta zeros", "Diophantine depth", "Transcendence", "Random matrices", "The Langlands web", "Mock theta functions", "Absolute infinity"],
    ["Mirror & rotation", "Platonic forms", "Groups", "Conservation laws", "Crystals", "Topology", "Lie algebras", "The E8 lattice", "Dualities", "Category webs", "Symmetry breaking", "Exceptional structures", "Final symmetry"],
    ["Dice & odds", "Error curves", "Entropy", "Brownian motion", "Statistical mechanics", "Quantum jumps", "Uncertainty", "Entanglement", "Decoherence", "Information", "Black-hole entropy", "Quantum chaos", "The measurement problem"],
]

ROSTER_PATH = Path(__file__).resolve().parent / "roster386.json"
YETT_LEDGER_PATH = Path(__file__).resolve().parent / "yett_ledger.json"
YETT_NAME = "R.W. Yett"


def load_roster(path: Path | str = ROSTER_PATH) -> list[dict]:
    with open(path, encoding="utf-8") as f:
        doc = json.load(f)
    return doc["thinkers"]


def load_yett_ledger(path: Path | str = YETT_LEDGER_PATH) -> dict | None:
    """The Yett adjudication ledger, if present. When it exists it is
    authoritative for the disc's strengths — the roster file's Yett numbers
    are the superseded placeholder. Design agreed with R.W. Yett 2026-12-26:
    no human assigns this disc's numbers; verified strengths derive only from
    machine-checked evidence mapped to board concepts."""
    path = Path(path)
    if not path.exists():
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def yett_verified_strengths(ledger: dict) -> tuple[float, ...]:
    return tuple(float(ledger["domains"][str(d)]["strength"]) for d in range(N_DOMAINS))


def apply_yett_ledger(roster: list[dict], ledger: dict | None) -> list[dict]:
    if ledger is None:
        return roster
    out = []
    for entry in roster:
        if entry["name"] == YETT_NAME:
            entry = dict(entry)
            entry["p"] = list(yett_verified_strengths(ledger))
            entry["ledger_verified"] = True
        out.append(entry)
    return out


def _u32(x: int) -> int:
    return x & 0xFFFFFFFF


def _mulberry32(seed: int):
    state = _u32(seed)
    while True:
        state = _u32(state + 0x6D2B79F5)
        t = _u32((state ^ (state >> 15)) * (1 | state))
        t = _u32(_u32(t + _u32((t ^ (t >> 7)) * (61 | t))) ^ t)
        yield _u32(t ^ (t >> 14)) / 4294967296.0


@dataclass(frozen=True)
class Thinker:
    idx: int
    name: str
    field: str
    p: tuple[float, ...]
    primary: int
    z: float
    entry_col: int


def derive_thinkers(roster: Sequence[dict]) -> tuple[Thinker, ...]:
    """Z and entry column exactly as the production chat-matrix derives them:
    field sets the home side of the maths<->physics spectrum, the strength
    profile tilts it; the entry column is the thinker's strongest domain in
    X_ORDER."""
    out = []
    for i, entry in enumerate(roster):
        strengths = [float(x) for x in entry["p"]]
        field_name = entry["field"]
        primary = max(range(N_DOMAINS), key=lambda d: strengths[d])
        if field_name == "Physics":
            base = 0.8
        elif field_name == "Math":
            base = -0.8
        else:
            base = 0.25 if field_name.startswith("Physics") else -0.25
        tilt_num = (strengths[0] + strengths[1]) - (strengths[3] + strengths[4])
        tilt_den = strengths[0] + strengths[1] + strengths[3] + strengths[4]
        z = max(-1.0, min(1.0, base + 0.2 * tilt_num / tilt_den))
        out.append(Thinker(i, entry["name"], field_name, tuple(strengths), primary, z, X_ORDER.index(primary)))
    return tuple(out)


YETT_LEDGER = load_yett_ledger()
ROSTER = apply_yett_ledger(load_roster(), YETT_LEDGER)
THINKERS = derive_thinkers(ROSTER)
N_THINKERS = len(THINKERS)
YETT_INDEX = next((t.idx for t in THINKERS if t.name == YETT_NAME), -1)


def action_count(n_thinkers: int, max_crew_size: int = 3) -> int:
    return 1 + sum(comb(n_thinkers, k) for k in range(1, max_crew_size + 1))


# Canonical count for the v2 roster at max crew size 3: 1 + 386 + 74,305 + 9,511,040.
ACTION_COUNT_MAX_CREW_3 = action_count(N_THINKERS, 3)


def crew_size_blocks(n_thinkers: int, max_crew_size: int = 3) -> tuple[tuple[int, int, int], ...]:
    """Contiguous [start, end) action-index blocks per crew size, in layout order:
    pass at 0, then size-1 crews, then size-2, and so on."""
    blocks = [(0, 1, 0)]
    start = 1
    for k in range(1, max_crew_size + 1):
        width = comb(n_thinkers, k)
        blocks.append((start, start + width, k))
        start += width
    return tuple(blocks)


def _unrank_combination(n: int, k: int, idx: int) -> tuple[int, ...]:
    """idx-th k-combination of range(n) in lexicographic (itertools) order."""
    combo = []
    start = 0
    for i in range(k):
        for x in range(start, n):
            c = comb(n - x - 1, k - i - 1)
            if idx < c:
                combo.append(x)
                start = x + 1
                break
            idx -= c
    return tuple(combo)


def _rank_combination(n: int, combo: Sequence[int]) -> int:
    """Inverse of _unrank_combination for a sorted duplicate-free crew."""
    idx = 0
    k = len(combo)
    start = 0
    for i, x in enumerate(combo):
        for y in range(start, x):
            idx += comb(n - y - 1, k - i - 1)
        start = x + 1
    return idx


def decode_action(action: int, n_thinkers: int = N_THINKERS, max_crew_size: int = 3) -> tuple[int, ...]:
    """Lazy decode: no catalogue is materialised. O(max_crew_size * n_thinkers)."""
    action = int(action)
    if action == 0:
        return ()
    start = 1
    for k in range(1, max_crew_size + 1):
        width = comb(n_thinkers, k)
        if action < start + width:
            return _unrank_combination(n_thinkers, k, action - start)
        start += width
    raise ValueError(f"action {action} out of range for {n_thinkers} thinkers, max crew {max_crew_size}")


def encode_crew(crew: Iterable[int], n_thinkers: int = N_THINKERS, max_crew_size: int = 3) -> int:
    combo = tuple(sorted(set(int(x) for x in crew)))
    if len(combo) > max_crew_size or any(not 0 <= x < n_thinkers for x in combo):
        raise ValueError(f"crew {combo} not representable for {n_thinkers} thinkers, max crew {max_crew_size}")
    if not combo:
        return 0
    start = 1
    for k in range(1, len(combo)):
        start += comb(n_thinkers, k)
    return start + _rank_combination(n_thinkers, combo)


def build_action_catalog(n_thinkers: int = N_THINKERS, max_crew_size: int = 3) -> tuple[tuple[int, ...], ...]:
    """Materialised catalogue for small rosters and tests only. The training
    environment never uses this at production roster size."""
    crews = [()]
    for size in range(1, max_crew_size + 1):
        crews.extend(itertools.combinations(range(n_thinkers), size))
    return tuple(crews)


def postulated_rows_for(ledger: dict | None, domain: int) -> list[dict]:
    """Postulated physics-mapping claims covering a domain, deepest-first.
    These are visible claims only — they must never enter margin arithmetic."""
    if ledger is None:
        return []
    return list(ledger["domains"][str(domain)].get("postulated", []))


@dataclass
class Cell:
    col: int
    row: int
    domain: int
    z: float
    label: str
    diff: float
    lit: bool = False
    attempts: int = 0
    blocked: bool = False
    lit_by: str | None = None
    lit_batch: int = -1
    z_sides: dict[str, str] = field(default_factory=dict)

    def effective_difficulty(self, difficulty_scale: float = 1.0) -> float:
        return self.diff * difficulty_scale - min(2.4, self.attempts * 0.6)


def build_board(seed: int = 2026) -> list[Cell]:
    rng = _mulberry32(seed)
    cells = []
    for row in range(ROWS):
        for col in range(COLS):
            domain = X_ORDER[col]
            diff = 3.0 + row * 0.6 + (next(rng) - 0.5) * 0.9
            cells.append(Cell(col, row, domain, DOMAINS[domain]["z"], CONCEPTS[domain][row], diff))
    return cells


def cell_index(col: int, row: int) -> int:
    return row * COLS + col


def cell_at(cells: Sequence[Cell], col: int, row: int) -> Cell:
    return cells[cell_index(col, row)]


def find_path(cells: Sequence[Cell]) -> list[Cell] | None:
    seen: set[tuple[int, int]] = set()
    prev: dict[tuple[int, int], tuple[int, int] | None] = {}
    queue: deque[Cell] = deque()
    for col in range(COLS):
        top = cell_at(cells, col, 0)
        if top.lit:
            key = (col, 0)
            seen.add(key)
            prev[key] = None
            queue.append(top)
    while queue:
        cur = queue.popleft()
        if cur.row == ROWS - 1:
            path = []
            node: tuple[int, int] | None = (cur.col, cur.row)
            while node is not None:
                path.append(cell_at(cells, node[0], node[1]))
                node = prev[node]
            return list(reversed(path))
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                if dr == 0 and dc == 0:
                    continue
                rr, cc = cur.row + dr, cur.col + dc
                if not (0 <= rr < ROWS and 0 <= cc < COLS):
                    continue
                key = (cc, rr)
                nxt = cell_at(cells, cc, rr)
                if nxt.lit and key not in seen:
                    seen.add(key)
                    prev[key] = (cur.col, cur.row)
                    queue.append(nxt)
    return None


def frontier_cells(cells: Sequence[Cell]) -> list[Cell]:
    blocked = [c for c in cells if c.blocked and not c.lit]
    if not blocked:
        return []
    max_row = max(c.row for c in blocked)
    return [c for c in blocked if c.row == max_row]


def target_cells(cells: Sequence[Cell], deepest: int) -> list[Cell]:
    front = frontier_cells(cells)
    if front:
        return front
    if 0 <= deepest < ROWS - 1:
        return [c for c in cells if c.row == deepest + 1]
    return [c for c in cells if c.row == 0]


def legal_action_ranges(n_thinkers: int, max_crew_size: int, remaining_drops: int) -> list[tuple[int, int]]:
    """Legal action indices as contiguous [start, end) ranges — the vectorized
    replacement for scanning 9.5M individual crews."""
    if remaining_drops <= 0:
        return [(0, 1)]
    return [(s, e) for s, e, size in crew_size_blocks(n_thinkers, max_crew_size) if size <= remaining_drops]


def sample_legal_action(env: "PlinkoTrainingEnv", rng: random.Random, include_pass: bool = True) -> int:
    """Uniform legal action in O(1) without materialising the mask."""
    ranges = legal_action_ranges(env.n_thinkers, env.max_crew_size, env.max_drops - env.drops_used)
    if not include_pass:
        ranges = [(s, e) for s, e in ranges if s > 0]
    total = sum(e - s for s, e in ranges)
    pick = rng.randrange(total)
    for s, e in ranges:
        if pick < e - s:
            return s + pick
        pick -= e - s
    raise RuntimeError("unreachable")


def action_mask(env: "PlinkoTrainingEnv") -> np.ndarray:
    """Dense legality mask, computed block-wise in O(number of crew sizes).
    Consumers that only need sampling should prefer sample_legal_action —
    at roster 386 this array is ~9.5 MB."""
    remaining = env.max_drops - env.drops_used
    mask = np.zeros(env.action_space.n, dtype=np.int8)
    for start, end, size in crew_size_blocks(env.n_thinkers, env.max_crew_size):
        if size <= max(remaining, 0) or size == 0:
            mask[start:end] = 1
    if remaining <= 0:
        mask[:] = 0
        mask[0] = 1
    return mask


def score_action_against_targets(thinkers: Sequence[Thinker], crew: tuple[int, ...], targets: Sequence[Cell], difficulty_scale: float = 1.0) -> float:
    if not crew:
        return -0.25
    score = 0.0
    covered = set()
    for cell in targets:
        best = max(thinkers[i].p[cell.domain] for i in crew)
        score += best - cell.effective_difficulty(difficulty_scale)
        covered.add(cell.domain)
    zs = [thinkers[i].z for i in crew]
    score += 0.35 * len(covered)
    if any(z < 0 for z in zs) and any(z >= 0 for z in zs):
        score += 0.6
    score -= 0.1 * len(crew)
    return score


def candidate_actions(env: "PlinkoTrainingEnv", count: int = 24, include_pass: bool = True, anchor_count: int = 40) -> list[int]:
    """Scalable candidate generation for the 386-thinker roster.

    Stage 1 scores every singleton against the current target row (386 cheap
    evaluations) and keeps the top `anchor_count` anchors. Stage 2 enumerates
    all crews up to max crew size inside the anchors (~10,700 crews at the
    default 40 anchors), scores them, and returns the global action indices of
    the `count` best in rank order. This is the heuristic analogue of the
    game's own suggestCrew(): strong individuals first, complementary crews
    composed from them.
    """
    targets = target_cells(env.board, env.deepest)
    remaining = env.max_drops - env.drops_used
    max_size = min(env.max_crew_size, max(1, remaining))
    n = env.n_thinkers
    single_scores = sorted(
        ((score_action_against_targets(THINKERS, (i,), targets, env.difficulty_scale), i) for i in range(n)),
        reverse=True,
    )
    anchors = tuple(i for _, i in single_scores[: max(anchor_count, max_size)])
    scored: list[tuple[float, int, int]] = []
    for size in range(1, max_size + 1):
        for combo in itertools.combinations(anchors, size):
            action = encode_crew(combo, n, env.max_crew_size)
            scored.append((score_action_against_targets(THINKERS, combo, targets, env.difficulty_scale), -size, action))
    scored.sort(reverse=True)
    out = [action for _, _, action in scored[: max(1, count)]]
    if include_pass and 0 not in out:
        out.append(0)
    return list(dict.fromkeys(out))


# --- vectorized candidate generation -------------------------------------
# candidate_actions is the reference implementation; at roster 386 with
# anchor_count 40 it scores ~10.7k crews per call in pure Python (~0.4 s),
# which is too slow for per-step use inside learned-policy training.
# candidate_actions_fast applies the identical anchor-then-compose heuristic
# and scoring rule with numpy: same singleton anchor selection, same crew
# enumeration inside the anchors, same score_action_against_targets values,
# same (score desc, size asc, action desc) ordering, and the same lazy
# combinadic action indices — only the arithmetic is vectorized.

_FAST_CACHE: dict[int, tuple[np.ndarray, np.ndarray, np.ndarray]] = {}


def _fast_thinker_data(n_thinkers: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """(strength matrix n×6, z vector n, comb table (n+1)×4) for the first
    n_thinkers roster entries, cached per roster size."""
    if n_thinkers not in _FAST_CACHE:
        thinkers = THINKERS[:n_thinkers]
        p = np.asarray([t.p for t in thinkers], dtype=np.float64)
        z = np.asarray([t.z for t in thinkers], dtype=np.float64)
        table = np.zeros((n_thinkers + 1, 4), dtype=np.int64)
        for j in range(n_thinkers + 1):
            for k in range(4):
                table[j, k] = comb(j, k) if k <= j else 0
        _FAST_CACHE[n_thinkers] = (p, z, table)
    return _FAST_CACHE[n_thinkers]


def _crew_position_combos(anchor_count: int, size: int) -> np.ndarray:
    """All size-combinations of range(anchor_count) as an (M, size) int array,
    lexicographic order, matching itertools.combinations."""
    if size == 1:
        return np.arange(anchor_count, dtype=np.int64)[:, None]
    if size == 2:
        i, j = np.triu_indices(anchor_count, k=1)
        return np.stack([i, j], axis=1).astype(np.int64)
    if size == 3:
        # broadcast mask i<j<k over the cube (the training crew cap)
        g = np.arange(anchor_count, dtype=np.int64)
        ii, jj, kk = np.meshgrid(g, g, g, indexing="ij")
        mask = (ii < jj) & (jj < kk)
        return np.stack([ii[mask], jj[mask], kk[mask]], axis=1)
    return np.asarray(list(itertools.combinations(range(anchor_count), size)), dtype=np.int64).reshape(-1, size)


def _rank_crew_rows(n: int, table: np.ndarray, crews: np.ndarray) -> np.ndarray:
    """Vectorized _rank_combination for sorted duplicate-free crew rows.

    rank = sum_i [ C(n - s_i, k - i) - C(n - a_i, k - i) ] with s_0 = 0 and
    s_i = a_{i-1} + 1 — the closed form of the combinatorial number system
    loop used by _rank_combination."""
    m, k = crews.shape
    rank = np.zeros(m, dtype=np.int64)
    start = np.zeros(m, dtype=np.int64)
    for i in range(k):
        r = k - i
        a = crews[:, i]
        rank += table[n - start, r] - table[n - a, r]
        start = a + 1
    return rank


def candidate_actions_fast(
    env: "PlinkoTrainingEnv",
    count: int = 24,
    include_pass: bool = True,
    anchor_count: int = 40,
) -> list[int]:
    """Vectorized equivalent of candidate_actions (same heuristic, same
    ordering, same lazy action indices). Requires anchor_count >= count to
    guarantee `count` candidates whenever the drop budget allows crews.
    Falls back to the reference implementation for crew sizes above 3."""
    count = max(1, int(count))
    targets = target_cells(env.board, env.deepest)
    remaining = env.max_drops - env.drops_used
    max_size = min(env.max_crew_size, max(1, remaining))
    if max_size > 3:
        return candidate_actions(env, count, include_pass=include_pass, anchor_count=anchor_count)
    n = env.n_thinkers
    p_mat, z_vec, comb_table = _fast_thinker_data(n)
    if targets:
        td = np.fromiter((c.domain for c in targets), dtype=np.int64, count=len(targets))
        te = np.fromiter((c.effective_difficulty(env.difficulty_scale) for c in targets), dtype=np.float64, count=len(targets))
        coverage_term = 0.35 * len({c.domain for c in targets})
        diff_sum = float(te.sum())
    else:
        td = np.zeros(0, dtype=np.int64)
        coverage_term = 0.0
        diff_sum = 0.0
    # singleton scores: identical to score_action_against_targets for k=1 —
    # the coverage term is crew-independent (target domains are added
    # unconditionally) and a single thinker can never mix z signs.
    if td.size:
        single_scores = p_mat[:, td].sum(axis=1) - diff_sum + coverage_term - 0.1
    else:
        single_scores = np.full(n, coverage_term - 0.1, dtype=np.float64)
    # reference order: sorted((score, i), reverse=True) -> score desc, i desc
    order = np.lexsort((-np.arange(n, dtype=np.int64), -single_scores))
    n_anchors = min(max(int(anchor_count), max_size), n)
    anchors = order[:n_anchors].astype(np.int64)

    # contiguous action-index block start per crew size (pass occupies 0)
    block_start = {0: 0}
    start = 1
    for size in range(1, env.max_crew_size + 1):
        block_start[size] = start
        start += comb(n, size)

    all_scores: list[np.ndarray] = []
    all_sizes: list[np.ndarray] = []
    all_actions: list[np.ndarray] = []
    for size in range(1, max_size + 1):
        if n_anchors < size:
            continue
        pos = _crew_position_combos(n_anchors, size)
        if pos.shape[0] == 0:
            continue
        crews = np.sort(anchors[pos], axis=1)
        strengths = p_mat[crews]  # (M, size, 6)
        if td.size:
            best = strengths[:, :, td].max(axis=1)  # (M, T)
            fit = best.sum(axis=1) - diff_sum
        else:
            fit = np.zeros(crews.shape[0], dtype=np.float64)
        zc = z_vec[crews]  # (M, size)
        zmix = (zc < 0.0).any(axis=1) & (zc >= 0.0).any(axis=1)
        scores = fit + coverage_term + 0.6 * zmix.astype(np.float64) - 0.1 * size
        ranks = _rank_crew_rows(n, comb_table, crews)
        actions = block_start[size] + ranks
        all_scores.append(scores)
        all_sizes.append(np.full(scores.shape[0], size, dtype=np.int64))
        all_actions.append(actions)

    if not all_scores:
        out: list[int] = []
    else:
        scores = np.concatenate(all_scores)
        sizes = np.concatenate(all_sizes)
        actions = np.concatenate(all_actions)
        # reference order: scored tuples (score, -size, action) sorted
        # reverse=True -> score desc, size asc, action desc.
        ranked = np.lexsort((-actions, sizes, -scores))[: max(1, count)]
        out = [int(actions[i]) for i in ranked]
    if include_pass and 0 not in out:
        out.append(0)
    return list(dict.fromkeys(out))


@dataclass
class SimDisc:
    thinker: Thinker
    col: float
    row: int
    last_cell: Cell | None = None
    retry_count: int = 0
    outcome: str = "falling"


class PlinkoTrainingEnv(gym.Env):
    metadata = {"render_modes": []}

    def __init__(
        self,
        seed: int = 2026,
        max_drops: int = 12,
        max_crew_size: int = 3,
        fall_mode: str = "clean_fall",
        difficulty_scale: float = 1.0,
        noise_scale: float = 0.5,
        merge_weight: float = MERGE_W,
        fake_merge_weight: float = FAKE_MERGE_W,
        n_thinkers: int = N_THINKERS,
        reward_mode: str = "shaped",
    ) -> None:
        if fall_mode not in {"clean_fall", "legacy_hung_up"}:
            raise ValueError("fall_mode must be clean_fall or legacy_hung_up")
        if reward_mode not in {"shaped", "sparse"}:
            raise ValueError("reward_mode must be shaped or sparse")
        if not 1 <= n_thinkers <= N_THINKERS:
            raise ValueError("n_thinkers must be within the loaded roster")
        self.base_seed = int(seed)
        self.max_drops = int(max_drops)
        self.max_crew_size = int(max_crew_size)
        self.fall_mode = fall_mode
        self.difficulty_scale = float(difficulty_scale)
        self.noise_scale = float(noise_scale)
        self.merge_weight = float(merge_weight)
        self.fake_merge_weight = float(fake_merge_weight)
        self.n_thinkers = int(n_thinkers)
        self.reward_mode = reward_mode
        self.thinkers = THINKERS[: self.n_thinkers]
        self.action_space = spaces.Discrete(action_count(self.n_thinkers, max_crew_size))
        self.observation_space = spaces.Box(low=0.0, high=1.0, shape=(ROWS * COLS * 6 + 6 + self.n_thinkers,), dtype=np.float32)
        self.rng = random.Random(self.base_seed)
        self.episode_seed = self.base_seed
        self.board: list[Cell] = []
        self.discs: list[SimDisc] = []
        self.settled_discs: list[SimDisc] = []
        self.drops_used = 0
        self.batch_seq = 0
        self.deepest = -1
        self.path_cells: list[Cell] | None = None
        self.merged_total = 0
        self.fake_merge_total = 0
        self.thinker_drop_counts = np.zeros(self.n_thinkers, dtype=np.float32)
        self.episode_steps = 0
        self.reset(seed=self.base_seed)

    def decode(self, action: int) -> tuple[int, ...]:
        return decode_action(action, self.n_thinkers, self.max_crew_size)

    def reset(self, *, seed: int | None = None, options: dict | None = None):
        super().reset(seed=seed)
        self.episode_seed = self.base_seed if seed is None else int(seed)
        self.rng = random.Random(self.episode_seed)
        self.board = build_board(self.episode_seed)
        self.discs = []
        self.settled_discs = []
        self.drops_used = 0
        self.batch_seq = 0
        self.deepest = -1
        self.path_cells = None
        self.merged_total = 0
        self.fake_merge_total = 0
        self.thinker_drop_counts = np.zeros(self.n_thinkers, dtype=np.float32)
        self.episode_steps = 0
        return self._observation(), self._info([], {"win": 0.0})

    def clone(self) -> "PlinkoTrainingEnv":
        new = object.__new__(PlinkoTrainingEnv)
        new.base_seed = self.base_seed
        new.max_drops = self.max_drops
        new.max_crew_size = self.max_crew_size
        new.fall_mode = self.fall_mode
        new.difficulty_scale = self.difficulty_scale
        new.noise_scale = self.noise_scale
        new.merge_weight = self.merge_weight
        new.fake_merge_weight = self.fake_merge_weight
        new.n_thinkers = self.n_thinkers
        new.reward_mode = self.reward_mode
        new.thinkers = self.thinkers
        new.action_space = self.action_space
        new.observation_space = self.observation_space
        new.rng = random.Random()
        new.rng.setstate(self.rng.getstate())
        new.episode_seed = self.episode_seed
        new.board = copy.deepcopy(self.board)
        new.discs = copy.deepcopy(self.discs)
        new.settled_discs = copy.deepcopy(self.settled_discs)
        new.drops_used = self.drops_used
        new.batch_seq = self.batch_seq
        new.deepest = self.deepest
        new.path_cells = copy.deepcopy(self.path_cells)
        new.merged_total = self.merged_total
        new.fake_merge_total = self.fake_merge_total
        new.thinker_drop_counts = self.thinker_drop_counts.copy()
        new.episode_steps = self.episode_steps
        return new

    def _observation(self) -> np.ndarray:
        vals = []
        for cell in self.board:
            vals.extend([
                1.0 if cell.lit else 0.0,
                min(1.0, cell.attempts / 4.0),
                1.0 if cell.blocked and not cell.lit else 0.0,
                1.0 if "maths" in cell.z_sides else 0.0,
                1.0 if "physics" in cell.z_sides else 0.0,
                max(0.0, min(1.0, cell.effective_difficulty(self.difficulty_scale) / 12.0)),
            ])
        lit_count = sum(c.lit for c in self.board)
        converged = sum("maths" in c.z_sides and "physics" in c.z_sides for c in self.board)
        vals.extend([
            max(0.0, (self.deepest + 1) / ROWS),
            min(1.0, self.drops_used / max(1, self.max_drops)),
            lit_count / (ROWS * COLS),
            1.0 if self.path_cells else 0.0,
            len(self.settled_discs) / max(1, self.max_drops),
            converged / (ROWS * COLS),
        ])
        vals.extend((self.thinker_drop_counts / max(1, self.max_drops)).astype(float).tolist())
        arr = np.asarray(vals, dtype=np.float32)
        return np.clip(arr, 0.0, 1.0)

    def _info(self, events: list[dict], reward_parts: dict[str, float]) -> dict:
        return {
            "seed": self.episode_seed,
            "drops_used": self.drops_used,
            "deepest": self.deepest,
            "path_connected": self.path_cells is not None,
            "events": events,
            "reward_parts": reward_parts,
            "settled_count": len(self.settled_discs),
            "lit_count": sum(c.lit for c in self.board),
            "merged_total": self.merged_total,
            "fake_merge_total": self.fake_merge_total,
        }

    def step(self, action: int):
        if self.path_cells is not None or self.drops_used >= self.max_drops:
            raise RuntimeError("step called after episode end; call reset")
        action = int(action)
        if not 0 <= action < self.action_space.n:
            raise ValueError(f"invalid action {action}")
        crew_ids = self.decode(action)
        events: list[dict] = []
        reward_parts = {key: 0.0 for key in REWARD_PART_KEYS}
        self.episode_steps += 1
        if not crew_ids:
            reward_parts["pass_penalty"] = -1.0
            return self._emit(events, reward_parts, True, False)
        remaining = self.max_drops - self.drops_used
        if len(crew_ids) > remaining:
            raise ValueError(f"crew size {len(crew_ids)} exceeds remaining drop budget {remaining}")
        self.batch_seq += 1
        batch_id = self.batch_seq
        crew = [self.thinkers[i] for i in crew_ids]
        self.drops_used += len(crew)
        for idx in crew_ids:
            self.thinker_drop_counts[idx] += 1.0
        reward_parts["drop_cost"] = -0.05 * len(crew)
        same_before: dict[int, int] = {}
        for thinker in crew:
            n_same = same_before.get(thinker.entry_col, 0)
            same_before[thinker.entry_col] = n_same + 1
            disc = SimDisc(thinker, min(COLS - 1.0, thinker.entry_col + n_same * 0.18), -1)
            events.extend(self._simulate_disc(disc, crew, batch_id, reward_parts))
            self.discs.append(disc)
        if self.path_cells is None:
            self.path_cells = find_path(self.board)
            if self.path_cells is not None:
                reward_parts["win"] = 5.0
                events.append({"type": "win", "path_len": len(self.path_cells)})
        terminated = self.path_cells is not None
        truncated = False
        if not terminated and self.drops_used >= self.max_drops:
            truncated = True
            events.append({"type": "budget_exhausted", "drops_used": self.drops_used})
        return self._emit(events, reward_parts, terminated, truncated)

    def _emit(self, events: list[dict], reward_parts: dict[str, float], terminated: bool, truncated: bool):
        """Assemble the step return. reward_parts always accumulates the full
        shaped decomposition internally; in sparse mode only SPARSE_REWARD_KEYS
        are exposed and paid, and the shaped-equivalent total is reported as
        info["shaped_reward"] so sparse runs remain auditable against shaped
        ones. Transitions, observations, masks, and termination are identical
        across reward modes — only the scalar reward and exposed parts differ."""
        if self.reward_mode == "sparse":
            exposed = {key: float(reward_parts[key]) for key in SPARSE_REWARD_KEYS}
            reward = float(sum(exposed.values()))
            info = self._info(events, exposed)
            info["reward_mode"] = self.reward_mode
            info["shaped_reward"] = float(sum(reward_parts.values()))
        else:
            reward = float(sum(reward_parts.values()))
            info = self._info(events, reward_parts)
            info["reward_mode"] = self.reward_mode
        return self._observation(), reward, terminated, truncated, info

    def _simulate_disc(self, disc: SimDisc, crew: Sequence[Thinker], batch_id: int, reward_parts: dict[str, float]) -> list[dict]:
        events: list[dict] = []
        while disc.row < ROWS:
            if disc.row == ROWS - 1:
                disc.outcome = "bottom"
                reward_parts["bottom"] += 1.0
                events.append({"type": "bottom", "thinker": disc.thinker.name})
                break
            choice = self._choose(disc, crew, batch_id)
            if choice is None:
                disc.outcome = "spent"
                events.append({"type": "spent", "thinker": disc.thinker.name, "reason": "no_candidate"})
                reward_parts["stall_penalty"] -= 0.2
                break
            cell, margin, detail = choice
            if margin >= 0.0:
                newly_lit = not cell.lit
                was_converged = "maths" in cell.z_sides and "physics" in cell.z_sides
                side = "maths" if disc.thinker.z < 0 else "physics"
                cell.z_sides[side] = disc.thinker.name
                if newly_lit:
                    cell.lit = True
                    cell.blocked = False
                    cell.lit_by = disc.thinker.name
                    cell.lit_batch = batch_id
                    reward_parts["pass_cell"] += 0.25
                if not was_converged and "maths" in cell.z_sides and "physics" in cell.z_sides:
                    self.merged_total += 1
                    ordinal = self.merged_total
                    depth_factor = (cell.row + 1) / ROWS
                    magnitude = ordinal * ordinal * depth_factor
                    earned = margin - detail["foothold"] >= 0.0
                    merge_event = {
                        "cell": cell.label,
                        "row": cell.row,
                        "ordinal": ordinal,
                        "depth_factor": depth_factor,
                        "margin": margin,
                        "margin_without_foothold": margin - detail["foothold"],
                    }
                    if earned:
                        reward_parts["merge"] += self.merge_weight * magnitude
                        events.append({"type": "merge", **merge_event})
                    else:
                        self.fake_merge_total += 1
                        reward_parts["fake_merge"] -= self.fake_merge_weight * magnitude
                        events.append({"type": "fake_merge", **merge_event})
                disc.col = float(cell.col)
                disc.row = cell.row
                disc.last_cell = cell
                disc.retry_count = 0
                if cell.row > self.deepest:
                    reward_parts["depth"] += 0.4 * (cell.row - self.deepest)
                    self.deepest = cell.row
                events.append({"type": "pass", "thinker": disc.thinker.name, "row": cell.row, "col": cell.col, "cell": cell.label, "margin": margin, "newly_lit": newly_lit, **detail})
                continue
            cell.attempts += 1
            cell.blocked = not cell.lit
            reward_parts["crack"] += 0.05
            events.append({"type": "crack", "thinker": disc.thinker.name, "row": cell.row, "col": cell.col, "cell": cell.label, "margin": margin, "attempts": cell.attempts, **detail})
            if disc.thinker.name == YETT_NAME:
                for claim in postulated_rows_for(YETT_LEDGER, cell.domain):
                    if cell.row <= int(claim.get("target_row", -1)):
                        events.append({
                            "type": "postulate_blocked",
                            "thinker": disc.thinker.name,
                            "row": cell.row,
                            "col": cell.col,
                            "cell": cell.label,
                            "domain": cell.domain,
                            "claim": claim["claim"],
                            "target_concept": claim.get("target_concept", ""),
                            "scored": False,
                        })
            if self.fall_mode == "legacy_hung_up":
                disc.outcome = "settled"
                self.settled_discs.append(copy.deepcopy(disc))
                reward_parts["stall_penalty"] -= 0.2
                events.append({"type": "settled", "thinker": disc.thinker.name, "row": disc.row, "col": disc.col, "blocker": cell.label})
                break
            disc.retry_count = 1
            disc.outcome = "spent"
            reward_parts["stall_penalty"] -= 0.2
            events.append({"type": "spent", "thinker": disc.thinker.name, "row": disc.row, "col": disc.col, "blocker": cell.label, "retries": disc.retry_count})
            break
        return events

    def _choose(self, disc: SimDisc, crew: Sequence[Thinker], batch_id: int) -> tuple[Cell, float, dict] | None:
        next_row = disc.row + 1
        if next_row >= ROWS:
            return None
        center_col = int(round(disc.col))
        mates = [t for t in crew if t is not disc.thinker]
        active_count = len(mates)
        centroid = sum(t.entry_col for t in crew) / max(1, len(crew))
        best = None
        for dc in (-1, 1):
            c = center_col + dc
            if not 0 <= c < COLS:
                continue
            cell = cell_at(self.board, c, next_row)
            own = disc.thinker.p[cell.domain]
            syn = 0.0
            for mate in mates:
                syn += max(0.0, mate.p[cell.domain] - own) * 0.55
            for other in self.settled_discs:
                if abs(other.row - disc.row) <= 3 and abs(other.col - disc.col) <= 4:
                    syn += max(0.0, other.thinker.p[cell.domain] - own) * 0.275
            syn = min(3.5, syn)
            cluster = min(0.8, active_count * 0.4)
            conv = min(0.7, 0.35 * sum(1 for mate in mates if mate.z * disc.thinker.z < 0))
            foothold = 1.2 if cell.lit and cell.lit_batch != batch_id else 0.0
            gravity = 0.12 * abs(c - centroid) if active_count else 0.0
            luck = (self.rng.random() - 0.5) * self.noise_scale
            margin = own + syn + cluster + conv + foothold - cell.effective_difficulty(self.difficulty_scale) - gravity + luck
            detail = {"own": own, "synergy": syn + cluster, "convergence_bonus": conv, "foothold": foothold, "gravity": gravity, "luck": luck, "needs": cell.effective_difficulty(self.difficulty_scale)}
            if best is None or margin > best[1]:
                best = (cell, margin, detail)
        return best


class MCTSNode:
    def __init__(self, env: PlinkoTrainingEnv, candidates: Sequence[int], parent: "MCTSNode | None" = None, action: int | None = None) -> None:
        self.env = env
        self.parent = parent
        self.action = action
        self.untried = list(candidates)
        self.children: dict[int, MCTSNode] = {}
        self.visits = 0
        self.value = 0.0

    @property
    def terminal(self) -> bool:
        return self.env.path_cells is not None or self.env.drops_used >= self.env.max_drops

    def fully_expanded(self) -> bool:
        return not self.untried


class MCTSPlanner:
    def __init__(
        self,
        simulations: int = 64,
        candidate_count: int = 24,
        seed: int = 0,
        exploration: float = 1.4,
        rollout_depth: int = 8,
        candidate_fn=None,
    ) -> None:
        self.simulations = int(simulations)
        self.candidate_count = int(candidate_count)
        self.seed = int(seed)
        self.exploration = float(exploration)
        self.rollout_depth = int(rollout_depth)
        # candidate generator; defaults to the reference candidate_actions.
        # candidate_actions_fast is a drop-in for callers that need speed.
        self.candidate_fn = candidate_fn if candidate_fn is not None else candidate_actions

    def search(self, env: PlinkoTrainingEnv) -> tuple[int, dict]:
        root_env = env.clone()
        root = MCTSNode(root_env, self.candidate_fn(root_env, self.candidate_count))
        rng = random.Random(self.seed)
        for _ in range(self.simulations):
            node = root
            while node.fully_expanded() and node.children and not node.terminal:
                node = max(node.children.values(), key=lambda ch: self._ucb(ch))
            if not node.terminal and node.untried:
                action = node.untried.pop(0)
                child_env = node.env.clone()
                try:
                    child_env.step(action)
                except ValueError:
                    continue
                child = MCTSNode(child_env, self.candidate_fn(child_env, self.candidate_count), parent=node, action=action)
                node.children[action] = child
                node = child
            value = self._rollout(node.env.clone(), rng)
            while node is not None:
                node.visits += 1
                node.value += value
                node = node.parent
        if not root.children:
            legal = self.candidate_fn(root_env, self.candidate_count)
            action = legal[0]
        else:
            action = max(root.children.items(), key=lambda kv: (kv[1].visits, kv[1].value / max(1, kv[1].visits)))[0]
        receipt = {
            "simulations": self.simulations,
            "candidate_count": self.candidate_count,
            "root_visits": sum(ch.visits for ch in root.children.values()),
            "children": {str(a): {"visits": ch.visits, "mean_value": ch.value / max(1, ch.visits)} for a, ch in sorted(root.children.items())},
        }
        return action, receipt

    def _ucb(self, node: MCTSNode) -> float:
        if node.visits == 0:
            return float("inf")
        parent_visits = max(1, node.parent.visits if node.parent else 1)
        return node.value / node.visits + self.exploration * math.sqrt(math.log(parent_visits) / node.visits)

    def _rollout(self, env: PlinkoTrainingEnv, rng: random.Random) -> float:
        total = 0.0
        depth = 0
        while env.path_cells is None and env.drops_used < env.max_drops and depth < self.rollout_depth:
            choices = self.candidate_fn(env, min(12, self.candidate_count), include_pass=False)
            if not choices:
                break
            scores = []
            targets = target_cells(env.board, env.deepest)
            for action in choices:
                crew = env.decode(action)
                scores.append(score_action_against_targets(THINKERS, crew, targets, env.difficulty_scale))
            top = sorted(zip(scores, choices), reverse=True)[:4]
            action = rng.choice([a for _, a in top])
            try:
                _, reward, terminated, truncated, _ = env.step(action)
            except ValueError:
                break
            total += reward
            depth += 1
            if terminated or truncated:
                break
        return total


@dataclass(frozen=True)
class CurriculumStage:
    name: str
    difficulty_scale: float
    max_crew_size: int
    max_drops: int
    noise_scale: float
    objective: str


class Curriculum:
    length = 5

    def __init__(self, seed: int = 2026) -> None:
        self.seed = int(seed)
        self.stages = (
            CurriculumStage("single-disc clean fall", 0.45, 1, 18, 0.25, "learn the fall geometry and cracked-box mechanics"),
            CurriculumStage("pair synergy", 0.65, 2, 15, 0.35, "learn complementary crews and Z convergence"),
            CurriculumStage("frontier crews", 0.85, 3, 12, 0.45, "target blocked frontier cells rather than volume"),
            CurriculumStage("canonical board", 1.0, 3, 10, 0.50, "solve the reference difficulty within the game budget"),
            CurriculumStage("frontier adjudication", 1.15, 3, 9, 0.60, "retain performance under harder, noisier boards"),
        )

    def stage_for_iteration(self, iteration: int) -> CurriculumStage:
        idx = min(self.length - 1, max(0, int(iteration)))
        return self.stages[idx]

    def eval_seed(self, index: int) -> int:
        return self.seed + 1009 * (int(index) + 1)
