import { statSync } from 'node:fs';
import { resolve } from 'node:path';

import { Refusal } from '../core/git';
import { findCurrentProject } from '../core/projects';

export interface WhereResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

export function where(root: string): WhereResult {
  try {
    const start = resolve(root);
    if (!statSync(start, { throwIfNoEntry: false })?.isDirectory()) {
      throw new Refusal(`error: ${start} does not exist — pass --root an existing folder`);
    }
    return { code: 0, out: [findCurrentProject(start).folder], err: [] };
  } catch (error) {
    if (error instanceof Refusal) return { code: 1, out: [], err: [error.message] };
    throw error;
  }
}
