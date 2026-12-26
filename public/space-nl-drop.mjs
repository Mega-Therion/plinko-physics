// Natural-language drop parser for the Muse Space chat.
// Accepts phrases such as "drop Einstein", "drop Newton / Maxwell",
// "drop X/Y", and "drop R.W. Yett". Resolves one or two roster names.
// Does not drop anything by itself.

function norm(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function namesOf(thinker) {
  const aliases = Array.isArray(thinker.alias) ? thinker.alias : [];
  return [thinker.name, ...aliases].map(norm).filter(Boolean);
}

export function resolveThinker(query, roster) {
  const q = norm(query);
  if (!q) return null;
  let best = null;
  for (const thinker of roster) {
    for (const name of namesOf(thinker)) {
      if (name === q) return thinker;
      if (!best && (name.startsWith(q) || q.startsWith(name)) && Math.min(name.length, q.length) >= 3) {
        best = thinker;
      }
    }
  }
  return best;
}

export function parseNaturalDrop(text, roster) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const lowered = raw.toLowerCase();
  if (!/^\s*drop\b/.test(lowered)) return null;
  const body = raw.replace(/^\s*drop\b/i, "").trim();
  if (!body) return { ok: false, reason: "empty", names: [], thinkers: [] };

  const parts = body
    .split(/\s*(?:\/|,|\band\b)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0 || parts.length > 2) {
    return { ok: false, reason: "count", names: parts, thinkers: [] };
  }

  const thinkers = [];
  const missing = [];
  for (const part of parts) {
    const hit = resolveThinker(part, roster);
    if (!hit) missing.push(part);
    else if (!thinkers.includes(hit)) thinkers.push(hit);
  }
  if (missing.length) {
    return { ok: false, reason: "unknown", names: parts, missing, thinkers };
  }
  return {
    ok: true,
    names: thinkers.map((t) => t.name),
    thinkers,
  };
}
