import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const REPO = join(import.meta.dirname, '../..');
const CLI = join(REPO, 'dist/cli.js');
const EMAIL = 'ada@work.example';
const HOOKS = [
  ['session-start.sh', 'SessionStart'],
  ['subagent-start.sh', 'SubagentStart'],
] as const;

let root: string;
let shop: string;
let env: Record<string, string>;

/** A search path holding only the named programs, so the machine's own never answers. */
function searchPath(name: string, programs: string[]): string {
  const bin = join(root, name);
  mkdirSync(bin);
  for (const program of programs) {
    if (program === 'msg') {
      writeFileSync(join(bin, 'msg'), `#!/usr/bin/env bash\nexec node '${CLI}' "$@"\n`);
      chmodSync(join(bin, 'msg'), 0o755);
      continue;
    }
    const found = execFileSync('bash', ['-c', `command -v ${program}`], { encoding: 'utf8' });
    symlinkSync(program === 'node' ? process.execPath : found.trim(), join(bin, program));
  }
  return bin;
}

function msg(cwd: string, ...args: string[]): string {
  return execFileSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8' });
}

function repository(name: string): string {
  const folder = join(root, name);
  mkdirSync(folder);
  execFileSync('git', ['init', '--quiet'], { cwd: folder, env });
  execFileSync('git', ['config', 'user.email', EMAIL], { cwd: folder, env });
  // `msg link` takes a repository that has a commit.
  const first = ['-c', 'user.name=Ada', 'commit', '--quiet', '--allow-empty', '--message', 'first'];
  execFileSync('git', first, { cwd: folder, env });
  return folder;
}

function runHook(script: string, event: string, cwd: string, path = 'all') {
  const { status, stdout, stderr } = spawnSync('bash', [join(REPO, 'plugin/hooks', script)], {
    cwd: root,
    env: { ...env, PATH: join(root, path) },
    input: JSON.stringify({ cwd, hook_event_name: event }),
    encoding: 'utf8',
  });
  return { status, stdout, stderr };
}

const silent = { status: 0, stdout: '', stderr: '' };

beforeAll(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'msg-session-hooks-')));
  mkdirSync(join(root, 'tmp'));
  searchPath('all', ['bash', 'git', 'node', 'jq', 'msg']);
  searchPath('no-msg', ['bash', 'git', 'node', 'jq']);
  searchPath('no-jq', ['bash', 'git', 'node', 'msg']);
  searchPath('no-git', ['bash', 'node', 'jq', 'msg']);
  const failing = searchPath('failing-msg', ['bash', 'git', 'node', 'jq']);
  writeFileSync(join(failing, 'msg'), '#!/usr/bin/env bash\necho broken >&2\nexit 1\n');
  chmodSync(join(failing, 'msg'), 0o755);
  env = {
    PATH: join(root, 'all'),
    HOME: join(root, 'user'),
    MSG_HOMES: join(root, 'homes'),
    GIT_CONFIG_GLOBAL: join(root, 'gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    TMPDIR: join(root, 'tmp'),
    NPM_CONFIG_UPDATE_NOTIFIER: 'false',
    NPM_CONFIG_OFFLINE: 'true',
  };

  shop = repository('shop');
  msg(root, 'init', 'work', '--git-name', 'Ada', '--git-email', EMAIL, '-y');
  msg(join(root, 'homes', 'work'), 'link', shop, '-y');
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe.each(HOOKS)('%s', (script, event) => {
  it('hands on what msg context prints for the repository the payload names', () => {
    const expected = msg(shop, 'context', '--hook', event);

    expect(expected).toContain(`"hookEventName":"${event}"`);
    expect(runHook(script, event, shop)).toEqual({ ...silent, stdout: expected });
  });

  it('says nothing in a git repository no home has registered', () => {
    const other = repository(`other-${event}`);

    expect(runHook(script, event, other)).toEqual(silent);
  });

  it('says nothing without jq', () => {
    expect(runHook(script, event, shop, 'no-jq')).toEqual(silent);
  });
});

describe('with no msg on the PATH', () => {
  it('has session-start.sh say in one line how to install it', () => {
    const result = runHook('session-start.sh', 'SessionStart', shop, 'no-msg');

    expect(result).toMatchObject({ status: 0, stderr: '' });
    expect(JSON.parse(result.stdout)).toEqual({
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: expect.stringMatching(/^.*not on the PATH.*make install-local.*$/),
      },
    });
  });

  it('has subagent-start.sh say nothing', () => {
    expect(runHook('subagent-start.sh', 'SubagentStart', shop, 'no-msg')).toEqual(silent);
  });
});

describe('session-end.sh', () => {
  const run = (cwd: string, path?: string) => runHook('session-end.sh', 'SessionEnd', cwd, path);
  let half: string;

  beforeAll(() => {
    half = repository('half');
    msg(join(root, 'homes', 'work'), 'link', half, '-y');
    const docs = join(root, 'homes', 'work', 'half', 'docs');
    mkdirSync(join(docs, 'roadmap', '01-first'), { recursive: true });
    mkdirSync(join(docs, 'tasks', '01-first'), { recursive: true });
    writeFileSync(
      join(docs, 'roadmap', '01-first', 'README.md'),
      '# 01 — Item\n\n**Depends on:** — · **Estimate:** 3 · **Status:** not-started\n',
    );
    writeFileSync(
      join(docs, 'tasks', '01-first', '01-half.md'),
      '# 01 — Task\n\n**Tier:** standard\n\n## Acceptance criteria\n\n- [x] one\n- [ ] two\n',
    );
  });

  it('names the project on stderr, then lists what msg status --quiet prints', () => {
    const lines = msg(half, 'status', '--quiet');
    expect(lines).toMatch(/01-half\.md +1\/2\n$/);

    const { stderr, ...rest } = run(half);

    expect(rest).toEqual({ status: 0, stdout: '' });
    const [first, ...listed] = stderr.split('\n');
    expect(first).toMatch(/^msg: .* half$/);
    expect(listed.join('\n')).toBe(lines);
  });

  it('says nothing when msg status --quiet prints nothing', () => {
    expect(msg(shop, 'status', '--quiet')).toBe('');

    expect(run(shop)).toEqual(silent);
  });

  it('says nothing in a git repository no home has registered', () => {
    expect(run(repository('other-SessionEnd'))).toEqual(silent);
  });

  it.each(['no-msg', 'no-jq', 'no-git', 'failing-msg'])('says nothing with %s', (path) => {
    expect(run(half, path)).toEqual(silent);
  });
});
