#!/usr/bin/env node
// `msg` as this checkout builds it, on homes that can be thrown away. It is what
// `msg-dev` runs, and what `msg` means in a development session.
//
// MSG_HOMES alone would not keep it off the real homes: msg takes the home it is
// started in, or the one a path leads to, wherever the homes folder is. So a run that
// starts in another home, or names a path in one, is refused before msg starts.

import { existsSync, mkdirSync, readdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CLI = fileURLToPath(new URL('../dist/cli.js', import.meta.url));

const cache = process.env.XDG_CACHE_HOME || join(homedir(), '.cache');
mkdirSync(join(cache, 'msg-dev', 'homes'), { recursive: true });
const HOMES = join(realpathSync(cache), 'msg-dev', 'homes');

const args = process.argv.slice(2);
const paths = [
  process.cwd(),
  // A home in the folder can be a link to a real one.
  ...readdirSync(HOMES).map((name) => join(HOMES, name)),
  // Any argument may be a path. One that is not leads to the working folder.
  ...args.map((arg) => (arg.startsWith('-') ? arg.slice(arg.indexOf('=') + 1) : arg)),
];
const real = paths.map(findRealHome).find((home) => home !== undefined);

if (real !== undefined) {
  stop(
    `${real} is a real home, and this is the development build of msg — it works only on the homes in ${HOMES}`,
  );
} else if (!existsSync(CLI)) {
  stop(`${CLI} is missing — run npm run build in ${dirname(dirname(CLI))}`);
} else {
  process.env.MSG_HOMES = HOMES;
  process.argv[1] = CLI;
  await import(pathToFileURL(CLI).href);
}

/**
 * The home `path` is in, unless it is one of the homes that can be thrown away. The
 * path is followed as it is written, which is how msg reads it, and as it is on disk.
 * @param {string} path
 * @returns {string | undefined}
 */
function findRealHome(path) {
  const written = resolve(path);
  let there = written;
  while (!existsSync(there)) there = dirname(there);
  for (const start of [written, realpathSync(there)]) {
    for (let dir = start; ; dir = dirname(dir)) {
      if (existsSync(join(dir, 'home.yml')) && !realpathSync(dir).startsWith(HOMES + sep)) {
        return dir;
      }
      if (dirname(dir) === dir) break;
    }
  }
  return undefined;
}

/** @param {string} reason */
function stop(reason) {
  process.stderr.write(`error: ${reason}\n`);
  process.exitCode = 1;
}
