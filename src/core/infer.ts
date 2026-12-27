import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Parts } from './standards';

const API_FRAMEWORKS = [
  '@nestjs/core',
  'express',
  'fastify',
  'koa',
  'hono',
  '@hapi/hapi',
  '@apollo/server',
];
const WEB_FRAMEWORKS = [
  'react',
  'next',
  'vue',
  'nuxt',
  'svelte',
  '@sveltejs/kit',
  '@angular/core',
  'solid-js',
  'astro',
];
const AUTH_LIBRARIES = [
  'passport',
  '@nestjs/passport',
  '@nestjs/jwt',
  'jsonwebtoken',
  'jose',
  'next-auth',
  '@auth/core',
  'better-auth',
  'lucia',
];
const AUTH_SCOPES = ['@clerk/', '@auth0/'];
const API_PATHS = ['apps/api', 'packages/api', 'src/main.ts'];
const WEB_PATHS = ['apps/web', 'packages/web', 'index.html'];
const WORKSPACE_FOLDERS = ['apps', 'packages', 'libs'];

export interface Sign {
  kind: 'api' | 'web' | 'auth';
  where: string;
}

export interface Inference {
  /** `none` when the code shows neither an API nor a web app. */
  parts: Parts;
  /** Whether the code shows sign-in. Never true for a project with no part. */
  auth: boolean;
  signs: Sign[];
  /** The `package.json` files that could not be read, relative to the root. */
  skipped: string[];
}

/**
 * What a repository's code shows about the project: an API, a web app, sign-in.
 * It reads JavaScript and TypeScript only, so any other code shows no part.
 */
export function inferProject(root: string): Inference {
  const signs: Sign[] = [];
  const skipped: string[] = [];

  for (const manifest of packageManifests(root)) {
    for (const name of dependencyNames(root, manifest, skipped)) {
      const kind = kindOf(name);
      if (kind) signs.push({ kind, where: `${name} in ${manifest}` });
    }
  }
  for (const [kind, paths] of [
    ['api', API_PATHS],
    ['web', WEB_PATHS],
  ] as const) {
    for (const path of paths) {
      if (existsSync(join(root, path))) signs.push({ kind, where: `the path ${path}` });
    }
  }

  const found = (kind: Sign['kind']) => signs.some((sign) => sign.kind === kind);
  const api = found('api');
  const web = found('web');
  const parts: Parts = api && web ? 'both' : api ? 'api' : web ? 'web' : 'none';
  // Sign-in needs something to sign in to.
  const hasParts = parts !== 'none';

  return {
    parts,
    auth: hasParts && found('auth'),
    signs: signs.filter((sign) => sign.kind !== 'auth' || hasParts),
    skipped,
  };
}

/** The root's `package.json` and those one level into the workspace folders. */
function packageManifests(root: string): string[] {
  const folders = WORKSPACE_FOLDERS.flatMap((parent) => {
    if (!existsSync(join(root, parent))) return [];
    return readdirSync(join(root, parent))
      .sort()
      .map((child) => `${parent}/${child}/`);
  });
  return ['', ...folders]
    .map((folder) => `${folder}package.json`)
    .filter((manifest) => existsSync(join(root, manifest)));
}

function dependencyNames(root: string, manifest: string, skipped: string[]): string[] {
  try {
    const { dependencies, devDependencies } = JSON.parse(
      readFileSync(join(root, manifest), 'utf8'),
    );
    return Object.keys({ ...dependencies, ...devDependencies });
  } catch {
    skipped.push(manifest);
    return [];
  }
}

function kindOf(name: string): Sign['kind'] | undefined {
  if (API_FRAMEWORKS.includes(name)) return 'api';
  if (WEB_FRAMEWORKS.includes(name)) return 'web';
  if (AUTH_LIBRARIES.includes(name) || AUTH_SCOPES.some((scope) => name.startsWith(scope))) {
    return 'auth';
  }
  return undefined;
}
