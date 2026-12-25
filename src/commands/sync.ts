import { loadConfig, run } from '../../templates/scripts/roadmap-sync.mjs';
import { withProject } from '../core/projects';

export interface SyncResult {
  readonly code: number;
  readonly out: string[];
  readonly err: string[];
}

export function sync(root: string, check: boolean): SyncResult {
  return withProject(root, ({ folder }) => run(loadConfig(folder), check));
}
