import { existsSync, symlinkSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';

const CLI = join(import.meta.dirname, '../../dist/cli.js');
const PROGRAMS = ['cat', 'git', 'grep', 'ln', 'ls', 'npm', 'sh', 'sleep'];

/**
 * What the review script runs in: nothing of whoever runs the tests, and a
 * `PATH` of `bin` alone, where `msg` is missing until `addMsg` puts it there.
 */
export function reviewEnv(root: string, bin: string) {
  const folders = (process.env.PATH ?? '').split(delimiter);
  for (const program of PROGRAMS) {
    const found = folders.map((dir) => join(dir, program)).find((path) => existsSync(path));
    if (!found) throw new Error(`${program} is not on the PATH`);
    symlinkSync(found, join(bin, program));
  }
  symlinkSync(process.execPath, join(bin, 'node'));
  return {
    PATH: bin,
    HOME: join(root, 'user'),
    XDG_CONFIG_HOME: join(root, 'user/.config'),
    MSG_HOMES: join(root, 'homes'),
    GIT_CONFIG_GLOBAL: join(root, 'gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    NPM_CONFIG_UPDATE_NOTIFIER: 'false',
    NPM_CONFIG_OFFLINE: 'true',
  };
}

export function addMsg(bin: string): void {
  writeFileSync(join(bin, 'msg'), `#!/bin/sh\nexec node '${CLI}' "$@"\n`, { mode: 0o755 });
}
