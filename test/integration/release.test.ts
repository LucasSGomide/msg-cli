import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { machine, writeFile, type Machine } from '../tools/machine';

const REPO = join(import.meta.dirname, '../..');
const PACKAGE = '@lucas-gomide/msg-cli';

/**
 * Stands in for the part of `claude plugin` a release uses. What it knows is in the
 * configuration folder: where the marketplace is, and the commit the plugin is from.
 * CLAUDE_FAILS names a configuration folder and a subcommand that fails in it.
 */
const CLAUDE = `#!/usr/bin/env bash
config=\${CLAUDE_CONFIG_DIR:-$HOME/.claude}
state=$config/state.json
[[ -f $state ]] || { mkdir -p "$config/plugins" && echo '{}' > "$state"; }
save() { jq "$@" "$state" > "$state.new" && mv "$state.new" "$state"; }
source=$(jq -r '.source // empty' "$state")
[[ -z \${CLAUDE_FAILS:-} || "\${config##*/} $*" != "$CLAUDE_FAILS"* ]] || { echo "claude $1 $2 failed" >&2; exit 1; }
case "$*" in
  'plugin marketplace list --json')
    jq '[{name: "another", repo: "a/b"}] + if .source then [{name: "msg-cli", path: .source}] else [] end' "$state" ;;
  'plugin marketplace add '*) [[ -f $4/.claude-plugin/marketplace.json ]] && save --arg to "$4" '.source = $to' ;;
  'plugin marketplace update msg-cli') [[ -f $source/.claude-plugin/marketplace.json ]] ;;
  'plugin update msg@msg-cli')
    echo '{"plugins": {"msg@msg-cli": []}}' > "$config/plugins/installed_plugins.json"
    save --arg at "$(git -C "$source" rev-parse HEAD)" '.commit = $at' ;;
  'plugin validate '*) [[ -f $3/.claude-plugin/plugin.json ]] ;;
  *) echo "unexpected: claude $*" >&2; exit 1 ;;
esac
`;

let on: Machine;
let dev: string;
let stable: string;

/** Writes the version into the checkout and commits it. \`build\` is its build script. */
function version(number: string, build = `node build.mjs`): string {
  const manifest = {
    name: PACKAGE,
    version: number,
    type: 'module',
    bin: { msg: './dist/cli.js' },
    scripts: { build, check: 'exit ${CHECK_EXIT:-0}' },
  };
  writeFile(join(dev, 'package.json'), JSON.stringify(manifest));
  writeFile(
    join(dev, 'package-lock.json'),
    JSON.stringify({
      name: PACKAGE,
      version: number,
      lockfileVersion: 3,
      packages: { '': { name: PACKAGE, version: number } },
    }),
  );
  on.must(dev, 'git', 'add', '--all');
  on.must(dev, 'git', 'commit', '--quiet', '--message', `version ${number}`);
  return on.must(dev, 'git', 'rev-parse', 'HEAD');
}

const make = (target: string, env: Record<string, string> = {}, cwd = dev) =>
  on.run(cwd, 'make', target.split(' '), env);

/** What every project gets: the command, where it is, and where its plugin comes from. */
function used(config = '.claude-work') {
  const { source, commit } = JSON.parse(
    readFileSync(join(on.user, config, 'state.json'), 'utf8'),
  ) as { source: string; commit: string };
  return {
    msg: on.must(on.root, 'msg', '--version'),
    from: realpathSync(join(on.prefix, 'bin/msg')),
    plugin: source,
    commit,
  };
}

const stableOn = (number: string, commit: string) => ({
  msg: number,
  from: join(stable, 'dist/cli.js'),
  plugin: stable,
  commit,
});
const tags = (folder = dev) => on.must(folder, 'git', 'tag', '--list').split('\n').filter(Boolean);
/** The stable copy and whatever a release left beside it. */
const beside = () => (existsSync(dirname(stable)) ? readdirSync(dirname(stable)) : []);

beforeEach(() => {
  on = machine();
  on.program('claude', CLAUDE);
  dev = join(on.root, 'dev/msg-cli');
  stable = join(on.user, '.local/share/msg-cli');

  mkdirSync(join(dev, 'scripts'), { recursive: true });
  copyFileSync(join(REPO, 'Makefile'), join(dev, 'Makefile'));
  copyFileSync(join(REPO, 'scripts/release.sh'), join(dev, 'scripts/release.sh'));
  chmodSync(join(dev, 'scripts/release.sh'), 0o755);
  writeFile(join(dev, '.gitignore'), 'node_modules/\ndist/\n');
  writeFile(join(dev, '.claude-plugin/marketplace.json'), '{}');
  writeFile(join(dev, 'plugin/.claude-plugin/plugin.json'), '{}');
  writeFile(
    join(dev, 'build.mjs'),
    `import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
mkdirSync('dist', { recursive: true });
writeFileSync('dist/cli.js', '#!/usr/bin/env node\\nconsole.log(' + JSON.stringify(version) + ');\\n', { mode: 0o755 });
`,
  );
  on.must(on.root, 'git', 'init', '--quiet', '--bare', 'origin.git');
  on.must(dev, 'git', 'init', '--quiet');
  on.must(dev, 'git', 'remote', 'add', 'origin', join(on.root, 'origin.git'));
  version('1.0.0');

  // The machine as the README leaves it: all of it on this checkout.
  on.must(dev, 'make', 'install-local');
  on.must(dev, 'claude', 'plugin', 'marketplace', 'add', dev);
  on.must(dev, 'claude', 'plugin', 'update', 'msg@msg-cli');
});

afterEach(() => on.remove());

describe('make release', () => {
  it('moves the command and the plugin to a clone at the tag, and prints how to push the tag', () => {
    const commit = on.must(dev, 'git', 'rev-parse', 'HEAD');

    const result = make('release');

    expect(result.code, result.err).toBe(0);
    expect(used()).toEqual(stableOn('1.0.0', commit));
    expect(on.must(stable, 'git', 'describe', '--exact-match', '--tags')).toBe('v1.0.0');
    expect(on.must(dev, 'git', 'rev-parse', 'v1.0.0^{commit}')).toBe(commit);
    expect(result.out.trimEnd().split('\n').at(-1)).toBe('  git push origin v1.0.0');
    expect(tags(join(on.root, 'origin.git'))).toEqual([]);
    expect(beside()).toEqual(['msg-cli']);
  });

  it('keeps every project off what happens in the checkout until the next release', () => {
    make('release');
    const before = used();

    const commit = version('2.0.0');
    on.must(dev, 'npm', 'run', 'build');
    on.must(dev, 'git', 'checkout', '--quiet', '-b', 'feat/next');
    writeFile(join(dev, 'plugin/.claude-plugin/plugin.json'), 'broken');
    expect(used()).toEqual(before);

    on.must(dev, 'git', 'checkout', '--quiet', '--force', 'main');
    expect(make('release').code).toBe(0);
    expect(used()).toEqual(stableOn('2.0.0', commit));
    expect(beside()).toEqual(['msg-cli']);
  });

  it('moves the link of another Node version that leads to the checkout, and no other link', () => {
    const link = (node: string, to: string) => {
      const path = join(on.root, 'node', node, 'lib/node_modules', PACKAGE);
      mkdirSync(dirname(path), { recursive: true });
      symlinkSync(to, path);
      return path;
    };
    const other = link('v22', dev);
    const elsewhere = link('v20', on.user);

    expect(make('release').code).toBe(0);

    expect(realpathSync(other)).toBe(stable);
    expect(realpathSync(elsewhere)).toBe(on.user);
  });

  it.each([
    ['another branch', () => on.must(dev, 'git', 'checkout', '-b', 'feat/x'), /on feat\/x/],
    ['a file that is not committed', () => writeFile(join(dev, 'new.txt'), ''), /not committed/],
    ['a version that has a tag', () => on.must(dev, 'git', 'tag', 'v1.0.0'), /released already/],
  ])('refuses %s', (_, change, reason) => {
    change();
    const [before, tagged] = [used(), tags()];

    const result = make('release');

    expect(result.code).not.toBe(0);
    expect(result.err).toMatch(reason);
    expect([used(), tags(), beside()]).toEqual([before, tagged, []]);
  });

  it('refuses when a check fails', () => {
    const before = used();

    const result = make('release', { CHECK_EXIT: '1' });

    expect(result.err).toMatch(/a check failed, so 1\.0\.0 is not released/);
    expect([used(), tags(), beside()]).toEqual([before, [], []]);
  });

  describe('with a configuration folder of Claude Code for each account', () => {
    const none = { CLAUDE_CONFIG_DIR: '' };

    beforeEach(() => {
      for (const args of [
        ['marketplace', 'add', dev],
        ['update', 'msg@msg-cli'],
      ]) {
        on.run(dev, 'claude', ['plugin', ...args], none);
      }
      mkdirSync(join(on.user, '.claude-other'));
    });

    it('finds each one that has the plugin by itself, and leaves the others alone', () => {
      const commit = on.must(dev, 'git', 'rev-parse', 'HEAD');

      const result = make('release', none);

      expect(result.code, result.err).toBe(0);
      expect(used('.claude')).toEqual(stableOn('1.0.0', commit));
      expect(used('.claude-work')).toEqual(stableOn('1.0.0', commit));
      expect(readdirSync(join(on.user, '.claude-other'))).toEqual([]);
    });

    it('puts all of them back when one fails', () => {
      const before = [used('.claude'), used('.claude-work')];

      const result = make('release', { ...none, CLAUDE_FAILS: '.claude-work plugin update' });

      expect(result.err).toContain('are what they were before');
      expect([used('.claude'), used('.claude-work')]).toEqual(before);
      expect([tags(), beside()]).toEqual([[], []]);
    });
  });

  it('refuses when no configuration folder has the plugin', () => {
    const before = used();
    const nobody = join(on.root, 'nobody');
    mkdirSync(nobody);

    const result = make('release', { HOME: nobody, CLAUDE_CONFIG_DIR: '', MSG_STABLE: stable });

    expect(result.err).toMatch(/no configuration folder of Claude Code has the plugin/);
    expect([used(), tags(), beside()]).toEqual([before, [], []]);
  });

  it('refuses to replace a folder that is not a release, or that was changed by hand', () => {
    writeFile(join(stable, 'notes.txt'), 'mine');
    expect(make('release').err).toMatch(/is not a release of msg/);
    expect(readFileSync(join(stable, 'notes.txt'), 'utf8')).toBe('mine');

    const elsewhere = { MSG_STABLE: join(on.root, 'stable') };
    expect(make('release', elsewhere).code).toBe(0);
    version('2.0.0');
    writeFile(join(on.root, 'stable/notes.txt'), 'mine');
    expect(make('release', elsewhere).err).toMatch(/is not a release of msg/);
    expect(used().msg).toBe('1.0.0');
  });

  it.each([
    ['the clone does not build', 'exit 1', {}],
    ['the plugin is not updated', undefined, { CLAUDE_FAILS: '.claude-work plugin update' }],
    ['the command does not run', 'node build.mjs && chmod -x dist/cli.js', {}],
  ])('leaves the earlier version working when %s', (_, build, env) => {
    expect(make('release').code).toBe(0);
    const before = used();
    version('2.0.0', build);

    const result = make('release', env);

    expect(result.code).not.toBe(0);
    expect(result.err).toContain('are what they were before');
    expect(used()).toEqual(before);
    expect([tags(), beside()]).toEqual([['v1.0.0'], ['msg-cli']]);
  });

  it('puts the link and the marketplace of the checkout back when the first release fails', () => {
    // Runs when node is given the file, and not by its own name, which is tried last.
    version('2.0.0', "node build.mjs && sed -i.old '1s,.*,#!/none,' dist/cli.js");
    on.must(dev, 'node', 'build.mjs');
    const before = used();
    expect(before.from).toBe(join(dev, 'dist/cli.js'));

    expect(make('release').code).not.toBe(0);

    expect(used()).toEqual({ ...before, commit: on.must(dev, 'git', 'rev-parse', 'HEAD') });
    expect([tags(), beside()]).toEqual([[], []]);
  });
});

describe('make stable', () => {
  it('goes back to a release from any branch, and forward again', () => {
    const first = on.must(dev, 'git', 'rev-parse', 'HEAD');
    make('release');
    const second = version('2.0.0');
    make('release');
    on.must(dev, 'git', 'checkout', '--quiet', '-b', 'feat/next');
    writeFile(join(dev, 'new.txt'), '');

    expect(make('stable VERSION=1.0.0').code).toBe(0);
    expect(used()).toEqual(stableOn('1.0.0', first));

    expect(make('stable VERSION=v2.0.0').code).toBe(0);
    expect(used()).toEqual(stableOn('2.0.0', second));
    expect(tags()).toEqual(['v1.0.0', 'v2.0.0']);
  });

  it('puts the command back on the stable version it already has, without a build', () => {
    make('release');
    const before = used();
    on.must(dev, 'npm', 'link');
    expect(used().from).toBe(join(dev, 'dist/cli.js'));
    writeFile(join(stable, 'dist/kept'), '');

    expect(make('stable VERSION=1.0.0').code).toBe(0);

    expect(used()).toEqual(before);
    expect(existsSync(join(stable, 'dist/kept'))).toBe(true);
  });

  it.each(['stable', 'stable VERSION=9.9.9'])('names the releases when %s names none', (target) => {
    make('release');

    expect(make(target).err).toMatch(/name a version that was released.* there is 1\.0\.0/);
    expect(used().msg).toBe('1.0.0');
  });
});

describe('make install-local', () => {
  it('refuses on a machine that runs a stable msg', () => {
    make('release');
    const before = used();
    version('2.0.0');

    const result = make('install-local');

    expect(result.code).not.toBe(0);
    expect(result.err).toMatch(/runs the stable msg of .*make release/);
    expect(used()).toEqual(before);
  });
});
