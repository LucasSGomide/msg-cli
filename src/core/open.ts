import { spawn, type ChildProcess } from 'node:child_process';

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
    // spawn throws at once on an argument it cannot take, such as a null byte.
    let child: ChildProcess;
    try {
      child = spawn(command!, args, { detached: true, stdio: 'ignore' });
    } catch {
      return resolve(false);
    }
    child.once('error', () => resolve(false));
    child.once('spawn', () => {
      child.unref();
      resolve(true);
    });
  });
}
