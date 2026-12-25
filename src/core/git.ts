import { spawnSync } from 'node:child_process';

export interface GitResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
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
