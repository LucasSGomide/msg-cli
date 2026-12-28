import { spawn } from 'node:child_process';

import { UsageError } from '../core/errors';
import { GUIDE } from '../core/templates';

export interface GuideResult {
  readonly code: 0;
  readonly out: string[];
  readonly err: string[];
}

/** Opens the cheat sheet that ships with msg, so it always describes the msg that is installed. */
export async function guide(positionals: string[]): Promise<GuideResult> {
  if (positionals.length > 0) throw new UsageError('guide takes nothing after it — msg guide');
  const line = (await open(GUIDE))
    ? `opening ${GUIDE}`
    : `no browser could be started — open this file in one: ${GUIDE}`;
  return { code: 0, out: [line], err: [] };
}

/** Whether a program that opens the file was started. It is not waited for: it may run as long as the browser. */
function open(file: string): Promise<boolean> {
  const { DISPLAY, WAYLAND_DISPLAY } = process.env;
  // With no screen, xdg-open may start a browser that runs in the terminal.
  if (process.platform === 'linux' && !DISPLAY && !WAYLAND_DISPLAY) return Promise.resolve(false);

  const [command, ...args] =
    process.platform === 'darwin'
      ? ['open', file]
      : process.platform === 'win32'
        ? ['explorer.exe', file]
        : ['xdg-open', file];
  return new Promise((resolve) => {
    const child = spawn(command!, args, { detached: true, stdio: 'ignore' });
    child.once('error', () => resolve(false));
    child.once('spawn', () => {
      child.unref();
      resolve(true);
    });
  });
}
