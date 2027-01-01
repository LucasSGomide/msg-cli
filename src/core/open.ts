import { spawn } from 'node:child_process';

/** Whether a program that opens the file or the web address was started. It is not waited for: it may run as long as the browser. */
export function open(target: string): Promise<boolean> {
  const { DISPLAY, WAYLAND_DISPLAY } = process.env;
  // With no screen, xdg-open may start a browser that runs in the terminal.
  if (process.platform === 'linux' && !DISPLAY && !WAYLAND_DISPLAY) return Promise.resolve(false);

  const [command, ...args] =
    process.platform === 'darwin'
      ? ['open', target]
      : process.platform === 'win32'
        ? ['explorer.exe', target]
        : ['xdg-open', target];
  return new Promise((resolve) => {
    const child = spawn(command!, args, { detached: true, stdio: 'ignore' });
    child.once('error', () => resolve(false));
    child.once('spawn', () => {
      child.unref();
      resolve(true);
    });
  });
}
