// Explanatory criteria are pedagogical descriptions, not measurements or experimental findings.
export const ROW_GUIDANCE = Object.freeze([
  ['Geometric description','What mathematical space, coordinates, or geometric assumptions are being used?'],
  ['Kinematic description','What quantities describe position, velocity, and orbital or other motion?'],
  ['Dynamical law','What equations relate changes in state to forces, fields, or constraints?'],
  ['Action formulation','Can the model be stated through an action or variational principle?'],
  ['Field and gauge structure','Which fields, symmetries, and gauge choices are part of the formulation?'],
  ['Relativistic structure','How are spacetime events and Lorentz-invariant quantities represented?'],
  ['Curved spacetime','What metric and curvature structures enter the model?'],
  ['Quantum state space','What state space, operators, and observables define the quantum description?'],
  ['Quantum fields','Which fields, interactions, and symmetry groups are specified?'],
  ['Holographic relation','What precise dual description is proposed, and under what assumptions?'],
  ['Quantum gravity','What non-perturbative or Planck-scale claim is being formulated?'],
]);
export function rowGuidance(row) {
  const n = Number(row); if (!Number.isInteger(n) || n < 1 || n > 11) throw new RangeError('row must be an integer from 1 through 11');
  const [title, question] = ROW_GUIDANCE[n-1];
  return { row:n, title, question, evidenceStatus:'No source-backed measurements or experimental records are attached to this row in this repository.', evidence:[], sourcePolicy:'Add a traceable source, measured quantity, uncertainty, method, and date before treating a result as evidence.' };
}
