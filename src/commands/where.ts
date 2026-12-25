import { withProject } from '../core/projects';

export interface WhereResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

export function where(root: string): WhereResult {
  return withProject(root, ({ folder }) => ({ code: 0, out: [folder], err: [] }));
}
