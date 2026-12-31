import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';

import { wait } from './clock';

const GONE_WAIT_MS = 50;
const GONE_TRIES = 5;

/** What `use` returns. Undefined when its file is gone: another session may delete one at any moment. */
export function unlessGone<T>(use: () => T): T | undefined {
  try {
    return use();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

/**
 * What `read` returns, which lists files and then reads each. When one of them is gone it
 * reads again a moment later: another session may be deleting some. One that is still
 * missing after that, such as what a link leads to, is an error.
 */
export function readAgainIfGone<T extends object>(read: () => T): T {
  for (let tries = 1; tries < GONE_TRIES; tries += 1) {
    const found = unlessGone(read);
    if (found !== undefined) return found;
    wait(GONE_WAIT_MS);
  }
  return read();
}

/**
 * What a scaffolding run did, one entry per path it touched. `kept` is not a
 * failure — it is the never-overwrite rule working, and worth reporting so a
 * user who already had a file knows theirs won.
 */
export interface Change {
  readonly path: string;
  readonly action: 'created' | 'kept';
}

export class Recorder {
  readonly changes: Change[] = [];

  constructor(private readonly root: string) {}

  private rel(path: string): string {
    return relative(this.root, path).split('\\').join('/');
  }

  record(path: string, action: Change['action']): void {
    this.changes.push({ path: this.rel(path), action });
  }

  /** Nothing is ever overwritten. Re-running fills only the gaps. */
  writeIfAbsent(path: string, content: string): boolean {
    if (existsSync(path)) {
      this.record(path, 'kept');
      return false;
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, 'utf8');
    this.record(path, 'created');
    return true;
  }
}
