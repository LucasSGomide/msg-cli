import { spawn } from 'node:child_process';

/** Answers whether `wl-copy` took the text. */
export function wlCopy(text: string): Promise<boolean> {
  return new Promise((resolve) => {
    // It leaves a process behind that holds the clipboard and any output it was given, so it gets none, and only its own end is waited for.
    // With no focus to get, it waits for ever.
    const child = spawn('wl-copy', ['--type', 'text/plain'], {
      stdio: ['pipe', 'ignore', 'ignore'],
      timeout: 5000,
    });
    child.on('error', () => resolve(false));
    child.on('exit', (code) => resolve(code === 0));
    // It may end before it has read the text, and its exit code then says that it failed.
    child.stdin.on('error', () => undefined);
    child.stdin.end(text);
  });
}
