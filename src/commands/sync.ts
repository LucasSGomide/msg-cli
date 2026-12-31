import { run } from '../../templates/scripts/roadmap-sync.mjs';
import { inProject, type Outcome } from '../core/planning';

/** `msg sync`: writes the status of each item again, as its tasks give it. */
export function sync(root: string): Outcome {
  return inProject(root, (_, cfg) => ({ code: 0, out: run(cfg), err: [] }));
}
