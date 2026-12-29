import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts', 'test/**/*.test.mjs'],
    // Builds dist/cli.js, which the hook tests and the bin tests run.
    globalSetup: ['test/tools/global-setup.ts'],
    // Integration tests scaffold into temp dirs and shell out; give them room.
    testTimeout: 30_000,
    environment: 'node',
    // Git starts maintenance in the background after a commit. Its lock file comes and
    // goes while a test lists the repository, so no git of a test starts it. Set here,
    // these also replace what the shell passes in, such as an identity to commit as.
    env: {
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'maintenance.auto',
      GIT_CONFIG_VALUE_0: 'false',
    },
  },
});
