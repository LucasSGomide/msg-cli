import { existsSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

import { git, Refusal } from './git';
import { committerEnv, readCommittingHome, type Committer } from './homes';

// Git names the lock it could not take when another git is at work in the
// repository: a second msg, or the person. That one is over in a moment.
const LOCKED = /\.lock'|cannot lock ref/;
const LOCK_WAIT_MS = 100;
const LOCK_TRIES = 50;

/** Stops for that long. Git is run without handing the turn back, so the wait is too. */
function wait(milliseconds: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

/**
 * Commits what changed under the named paths of a home, as the home's identity,
 * and never pushes. What else is changed or staged in the home stays as it is.
 * Returns whether a commit was made: nothing to commit is not an error, and a
 * commit git refuses is a refusal of one line, which leaves nothing staged.
 *
 * That line says nothing was recorded: a caller that wrote before it commits
 * takes back what it wrote when this refuses. It also reads `identity` first,
 * with `readCommittingHome`, so that a home that names no committer refuses
 * before anything is written. `identity` is the home's own when left out.
 */
export function commitInHome(
  home: string,
  paths: readonly string[],
  message: string,
  identity: Committer = readCommittingHome(home),
): boolean {
  const env = {
    // Named, so that git never finds a repository around a home that is not one itself.
    GIT_DIR: join(home, '.git'),
    // A path is a path, also when its name holds a `*` or a `[`.
    GIT_LITERAL_PATHSPECS: '1',
    ...committerEnv(identity),
  };
  const must = (...args: string[]): string => {
    let { code, stdout, stderr } = git(home, args, env);
    for (let tries = 1; code !== 0 && LOCKED.test(stderr) && tries < LOCK_TRIES; tries += 1) {
      wait(LOCK_WAIT_MS);
      ({ code, stdout, stderr } = git(home, args, env));
    }
    if (code === 0) return stdout;
    const [said = ''] = `${stderr}${stdout}`.trim().split('\n');
    const why = said.replace(/^(?:error|fatal): /, '') || `git ${args[0]} failed`;
    throw new Refusal(`error: ${home} could not commit, nothing was recorded — git says: ${why}`);
  };

  // git refuses a path that is not there and that it has never seen. One that was
  // taken away with `git rm` is known to the last commit only, and is staged already.
  const named = paths.map((path) => relative(home, resolve(home, path)));
  const addable = named.filter(
    (path) =>
      existsSync(join(home, path)) ||
      git(home, ['ls-files', '--error-unmatch', '--', path], env).code === 0,
  );
  const removed = named.filter(
    (path) =>
      !addable.includes(path) &&
      git(home, ['cat-file', '-e', `HEAD:${path.split(sep).join('/')}`], env).code === 0,
  );
  const known = [...addable, ...removed];
  if (known.length === 0) return false;

  if (addable.length > 0) must('add', '--all', '--', ...addable);
  try {
    // Each file by name: git commits a folder only when it holds a file it knows.
    const staged = must('diff', '--cached', '--name-only', '--no-renames', '-z', '--', ...known)
      .split('\0')
      .filter((file) => file !== '');
    if (staged.length === 0) return false;

    must('commit', '--quiet', '--message', message, '--', ...staged);
    return true;
  } catch (error) {
    // Nothing stays staged for a commit that was not made. The refusal stands, reset or not.
    git(home, ['reset', '--quiet', '--', ...known], env);
    throw error;
  }
}
