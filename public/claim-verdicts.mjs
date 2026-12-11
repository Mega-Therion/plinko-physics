// Claim-level verification contract. This page has no prover.
// A catalog claim stays unbound. A caller-supplied status is ignored here.
// normalizeVerifierResponse is the only reader of a future service payload.

const STATUSES = new Set(['proved', 'derived', 'open', 'killed', 'error', 'timeout', 'unbound']);

export function claimForTheory(theory) {
  const claimId = `claim:${theory.id}`;
  return {
    claimId,
    claim_id: claimId,
    statement: `${theory.name} is a catalog entry and has no bound formal statement.`,
    subject_id: theory.id,
    claim_version: '1',
    formal_system: 'Lean',
    proof_artifact: null,
  };
}

export function verdictForClaim(claim) {
  const claimId = String(claim?.claim_id || claim?.claimId || '');
  const statement = String(claim?.statement || '');
  const valid = claimId.startsWith('claim:') && statement.length > 0;
  return {
    subject_id: String(claim?.subject_id || claimId.replace(/^claim:/, '') || ''),
    claim_id: claimId,
    claimId,
    claim_version: String(claim?.claim_version || '1'),
    formal_system: String(claim?.formal_system || 'Lean'),
    proof_artifact: null,
    status: 'unbound',
    reason: valid
      ? 'No catalog theory has a bound Lean statement. This note is about this claim only.'
      : 'A verdict needs one claim id and one statement.',
    checked_revision: null,
    checked_at: null,
    error: null,
    retryable: false,
  };
}

// A mismatched response does not inherit a verdict.
// A proved status without an inspectable proof artifact is an error.
export function normalizeVerifierResponse(request, response) {
  const expected = {
    subject_id: String(request?.subject_id || ''),
    claim_id: String(request?.claim_id || ''),
    claim_version: String(request?.claim_version || ''),
    formal_system: String(request?.formal_system || ''),
  };
  const actual = {
    subject_id: String(response?.subject_id || ''),
    claim_id: String(response?.claim_id || ''),
    claim_version: String(response?.claim_version || ''),
    formal_system: String(response?.formal_system || ''),
  };
  const mismatch = Object.keys(expected).some((key) => !expected[key] || expected[key] !== actual[key]);
  if (mismatch) {
    return {
      ...actual,
      proof_artifact: null,
      status: 'error',
      error: 'Verifier response does not match the requested subject, claim, version, and formal system.',
      retryable: false,
    };
  }
  const status = STATUSES.has(response?.status) ? response.status : 'error';
  const proofArtifact = typeof response?.proof_artifact === 'string' && response.proof_artifact.trim()
    ? response.proof_artifact.trim()
    : null;
  if (status === 'proved' && !proofArtifact) {
    return {
      ...actual,
      proof_artifact: null,
      status: 'error',
      error: 'A proved verdict requires an inspectable proof artifact.',
      retryable: false,
    };
  }
  if (status === 'timeout') {
    return {
      ...actual,
      proof_artifact: null,
      status,
      error: String(response?.error || 'Verification timed out.'),
      retryable: true,
    };
  }
  if (status === 'error') {
    return {
      ...actual,
      proof_artifact: null,
      status,
      error: String(response?.error || 'Verifier returned an error.'),
      retryable: Boolean(response?.retryable),
    };
  }
  return {
    ...actual,
    proof_artifact: proofArtifact,
    status,
    error: response?.error ? String(response.error) : null,
    retryable: Boolean(response?.retryable),
    checked_revision: response?.checked_revision || null,
    checked_at: response?.checked_at || null,
  };
}
