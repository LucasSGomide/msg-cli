import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AREA_SLUGS, type AreaSlug } from './areas';

/**
 * A project's shape is the question you actually have an answer to. Areas are
 * derived from it, so one question replaces six checkboxes.
 */
export const SHAPES = {
  api: ['back-end', 'api-stack', 'auth', 'naming'],
  web: ['front-end', 'web-stack', 'auth', 'design', 'naming'],
  both: AREA_SLUGS,
  'docs-only': ['design', 'naming'],
} as const satisfies Record<string, readonly AreaSlug[]>;

export type Shape = keyof typeof SHAPES;

export const SHAPE_NAMES = Object.keys(SHAPES) as Shape[];

export function isShape(value: string): value is Shape {
  return Object.hasOwn(SHAPES, value);
}

/**
 * Plenty of projects have no sign-in at all, so auth is a question rather than a
 * given — but only where it could mean something. A docs-only project has no
 * runtime to put a session in, and asking would be noise.
 */
export function supportsAuth(shape: Shape): boolean {
  return slugsOf(shape).includes('auth');
}

/**
 * Auth sits in the shape lists at its natural position and is filtered back out,
 * so declining it never reorders the areas a project does keep — the manifest
 * of an api project without auth is the api list minus one line.
 */
export function areasForShape(shape: Shape, auth = true): AreaSlug[] {
  return slugsOf(shape).filter((slug) => auth || slug !== 'auth');
}

/** The tuples are readonly literal types; widen once so they can be iterated. */
function slugsOf(shape: Shape): readonly AreaSlug[] {
  return SHAPES[shape];
}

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
  shape: Shape;
  auth: boolean;
  signs: Sign[];
  /** The `package.json` files that could not be read, relative to the root. */
  skipped: string[];
}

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
  const shape: Shape = api && web ? 'both' : api ? 'api' : web ? 'web' : 'docs-only';

  return {
    shape,
    auth: supportsAuth(shape) && found('auth'),
    signs: signs.filter((sign) => sign.kind !== 'auth' || supportsAuth(shape)),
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
