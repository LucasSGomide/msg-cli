import { copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: ['src/cli.ts'],
    format: ['esm'],
    target: 'node20',
    platform: 'node',
    // What only `msg dashboard` loads goes into files of its own.
    splitting: true,
    // The build below runs at the same time and writes there.
    clean: ['!dashboard/**'],
    // The CLI is a leaf: bundling @clack/prompts in means `npx` resolves one
    // tarball with no transitive install step.
    noExternal: [/.*/],
    banner: { js: '#!/usr/bin/env node' },
    // No dts — there is no public API, only a bin.
    dts: false,
    sourcemap: false,
  },
  {
    entry: { page: 'src/dashboard/page/main.ts' },
    outDir: 'dist/dashboard',
    format: ['esm'],
    target: 'es2022',
    platform: 'browser',
    onSuccess: async () => {
      copyFileSync('src/dashboard/page/page.css', 'dist/dashboard/page.css');
      // The library as one classic script, which the page loads only for a doc with a diagram.
      const mermaid = createRequire(import.meta.url).resolve('mermaid/dist/mermaid.min.js');
      copyFileSync(mermaid, 'dist/dashboard/mermaid.js');
    },
  },
]);
