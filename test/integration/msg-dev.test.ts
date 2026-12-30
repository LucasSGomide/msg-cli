import { mkdirSync, readFileSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { machine, writeFile, type Machine, type Ran } from '../tools/machine';

const REPO = join(import.meta.dirname, '../..');
const CLI = join(REPO, 'dist/cli.js');
const IDENTITY = ['--git-name', 'Ada', '--git-email', 'ada@work.example', '-y'];

let on: Machine;
/** The homes msg-dev works on. */
let homes: string;
/** A real home, in the folder of the real homes, with the project `shop`. */
let real: string;
let shop: string;

const dev = (cwd: string, ...args: string[]) =>
  on.run(cwd, join(REPO, 'scripts/msg-dev.mjs'), args);

/** Everything in the real home, with what git has of it. */
const realState = () => [
  on.must(real, 'git', 'log', '--format=%H'),
  on.must(real, 'git', 'status', '--porcelain', '--ignored'),
  on.must(on.root, 'ls', '-R', join(on.user, 'msg')),
];

function repository(name: string): string {
  const path = join(on.root, name);
  on.must(on.root, 'git', 'init', '--quiet', path);
  on.must(path, 'git', 'commit', '--quiet', '--allow-empty', '--message', 'first');
  return path;
}

beforeAll(() => {
  on = machine();
  homes = join(on.user, '.cache/msg-dev/homes');
  real = join(on.user, 'msg/work');
  shop = repository('shop');
  on.must(on.root, 'node', CLI, 'init', 'work', ...IDENTITY);
  on.must(real, 'node', CLI, 'link', shop, '-y');
});

afterAll(() => on.remove());

describe('msg-dev', () => {
  it('runs the build of this checkout on homes of its own', () => {
    const before = realState();
    const code = repository('code');

    expect(dev(on.root, 'init', 'trial', ...IDENTITY).code).toBe(0);
    expect(dev(join(homes, 'trial'), 'link', code, '-y').code).toBe(0);

    expect(dev(code, 'where').out).toBe(`${join(homes, 'trial/code')}\n`);
    expect(dev(on.root, 'homes').out).not.toContain(real);
    // The repository of a real project is one it does not know.
    expect(dev(shop, 'where').err).toMatch(/not registered in a home/);
    expect(realState()).toEqual(before);
  });

  it('keeps to its own homes when MSG_HOMES names others', () => {
    const elsewhere = { MSG_HOMES: join(on.user, 'msg') };

    const result = on.run(on.root, join(REPO, 'scripts/msg-dev.mjs'), ['homes'], elsewhere);

    expect(result.out).not.toContain(real);
  });

  describe('refuses, and names the real home', () => {
    const refusals: Array<[string, () => Ran]> = [
      ['started in it', () => dev(real, 'homes')],
      ['started in a project of it', () => dev(join(real, 'shop/docs'), 'sync')],
      ['given it as --root', () => dev(on.root, 'sync', '--root', join(real, 'shop'))],
      ['given it as --root=', () => dev(on.root, 'sync', `--root=${join(real, 'shop')}`)],
      ['given a path in it that is not there yet', () => dev(on.root, 'new', join(real, 'a/b'))],
      ['given a relative path to it', () => dev(on.user, 'sync', '--root', 'msg/work/shop')],
    ];

    it.each(refusals)('%s', (_, run) => {
      const before = realState();

      const result = run();

      expect(result).toMatchObject({ code: 1, out: '' });
      expect(result.err).toMatch(/^error: .*\n$/);
      expect(result.err).toContain(`${real} is a real home`);
      expect(realState()).toEqual(before);
    });

    it('given a link that leads to it', () => {
      const link = join(on.root, 'link');
      symlinkSync(real, link);

      expect(dev(on.root, 'sync', '--root', join(link, 'shop')).err).toMatch(/is a real home/);
    });

    it('given a link that is in it', () => {
      symlinkSync(shop, join(real, 'shop/code'));

      expect(dev(on.root, 'sync', '--root', join(real, 'shop/code')).err).toContain(real);
    });

    it('when one of its own homes is a link to it', () => {
      const cache = join(on.root, 'cache');
      mkdirSync(join(cache, 'msg-dev/homes'), { recursive: true });
      symlinkSync(real, join(cache, 'msg-dev/homes/work'));
      const env = { XDG_CACHE_HOME: cache };

      const result = on.run(on.root, join(REPO, 'scripts/msg-dev.mjs'), ['status', '--all'], env);

      expect(result).toMatchObject({ code: 1, out: '' });
      expect(result.err).toMatch(/homes\/work is a real home/);
    });
  });
});

describe('msg-dev-session', () => {
  const session = (cwd: string, ...args: string[]) =>
    on.run(cwd, join(REPO, 'scripts/msg-dev-session.sh'), args);
  /** What the session was started with, and what msg says in it. */
  const started = () => {
    const [cwd, msg, known, ...args] = readFileSync(join(on.root, 'session'), 'utf8').split('\0');
    return { cwd, msg, known, args: args.slice(0, -1) };
  };

  beforeAll(() => {
    on.program('msg', '#!/bin/sh\necho stable\n');
    on.program(
      'claude',
      `#!/usr/bin/env bash
printf '%s\\0' "$PWD" "$(msg --version)" "$(msg homes)" "$@" > '${on.root}/session'
echo "$HOOK_INPUT" | '${REPO}/plugin/hooks/branch-guard-pre.sh'
`,
    );
  });

  it('starts Claude Code where it is run, on the plugin and the msg of this checkout', () => {
    const { version } = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')) as {
      version: string;
    };
    dev(on.root, 'init', 'session', ...IDENTITY);

    expect(session(shop, '--model', 'haiku', 'say hi').code).toBe(0);

    const { cwd, msg, known, args } = started();
    expect([cwd, msg]).toEqual([shop, version]);
    expect(known).toContain('session');
    expect(known).not.toContain(real);
    const option = (name: string) => args[args.indexOf(name) + 1];
    expect(option('--plugin-dir')).toBe(join(REPO, 'plugin'));
    expect(option('--add-dir')).toBe(homes);
    // The user's settings are what loads the stable plugin.
    expect(option('--setting-sources')).toBe('project,local');
    expect(args.slice(-3)).toEqual(['--model', 'haiku', 'say hi']);
  });

  it('lets nothing edit the real homes', () => {
    const file = join(real, 'shop/docs/naming.md');
    const input = { cwd: shop, tool_input: { file_path: file } };

    const result = on.run(shop, join(REPO, 'scripts/msg-dev-session.sh'), [], {
      HOOK_INPUT: JSON.stringify(input),
    });

    expect(result).toMatchObject({ code: 2, err: expect.stringContaining('is a real home') });
    const { args } = started();
    expect(JSON.parse(args[args.indexOf('--settings') + 1]!)).toEqual({
      permissions: { deny: expect.arrayContaining([`Edit(/${dirname(real)}/**)`]) },
    });
  });

  it('refuses in a real home, and starts nothing', () => {
    writeFile(join(on.root, 'session'), 'none');

    const result = session(real);

    expect(result).toMatchObject({ code: 1, err: expect.stringContaining('is a real home') });
    expect(readFileSync(join(on.root, 'session'), 'utf8')).toBe('none');
  });
});
