import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../..', import.meta.url));

/**
 * The hook tests and the bin tests run `dist/cli.js`. Built once here, before any
 * test, it is the source that is under test and never an older build. It prints
 * nothing unless the build fails.
 */
export default function buildTheCli(): void {
  execFileSync('npm', ['run', '--silent', 'build', '--', '--silent'], {
    cwd: REPO,
    stdio: 'pipe',
    env: { ...process.env, NPM_CONFIG_UPDATE_NOTIFIER: 'false', NPM_CONFIG_OFFLINE: 'true' },
  });
}
