import { spawnSync } from 'node:child_process';

export interface GitResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** Understood, but not possible with what is on the machine. */
export class Refusal extends Error {
  /**
   * `unknown-folder` marks a folder msg knows nothing about. `details` are the
   * lines that go to stdout before the one line of the refusal.
   */
  constructor(
    message: string,
    readonly kind?: 'unknown-folder',
    readonly details: readonly string[] = [],
  ) {
    super(message);
  }
}

/** Never through a shell: an argument is passed to git exactly as given. */
export function git(
  cwd: string,
  args: readonly string[],
  env: Record<string, string> = {},
): GitResult {
  const { status, stdout, stderr, error } = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  if (error) throw error;
  return { code: status ?? 1, stdout, stderr };
}

/** What git printed, without the line break at its end. A call that fails is a refusal. */
export function mustGit(
  cwd: string,
  args: readonly string[],
  env?: Record<string, string>,
): string {
  const { code, stdout, stderr } = git(cwd, args, env);
  if (code !== 0) {
    throw new Refusal(`${stderr}${stdout}`.trim() || `error: git ${args[0]} failed`);
  }
  return stdout.replace(/\n$/, '');
}
