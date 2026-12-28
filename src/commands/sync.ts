import { loadConfig, run } from '../../templates/scripts/roadmap-sync.mjs';
import { withProject } from '../core/projects';

export interface SyncResult {
  readonly code: number;
  readonly out: string[];
  readonly err: string[];
}

export function sync(root: string, check: boolean): SyncResult {
  return withProject(root, ({ folder }) => {
    const result = run(loadConfig(folder), check);
    // The engine ends with 2 when it cannot read a doc. Here 2 is for wrong arguments only.
    return result.code === 2 ? { ...result, code: 1 } : result;
  });
}
