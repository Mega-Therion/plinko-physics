// Static verdict contract. The page reads this table.
// It does not call a prover, and it does not attach a verdict to a whole theory.

export function claimForTheory(theory) {
  return {
    claimId: `claim:${theory.id}`,
    statement: `${theory.name} is a catalog entry and has no bound formal statement.`,
  };
}

export function verdictForClaim(claim) {
  const claimId = String(claim?.claimId || '');
  const statement = String(claim?.statement || '');
  if (!claimId.startsWith('claim:') || statement.length === 0) {
    return {
      claimId,
      status: 'unbound',
      reason: 'A verdict needs one claim id and one statement.',
    };
  }
  return {
    claimId,
    status: 'unbound',
    reason: 'No catalog theory has a bound Lean statement. This note is about this claim only.',
  };
}
