import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { findCurrentHome, homesDir, listHomes, readHome, renderHome } from '../../src/core/homes';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'msg-homes-'));
  vi.stubEnv('HOME', join(root, 'user'));
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

function folder(...parts: string[]): string {
  const dir = join(root, ...parts);
  mkdirSync(dir, { recursive: true });
  return dir;
}

function home(...parts: string[]): string {
  const dir = folder(...parts);
  writeFileSync(join(dir, 'home.yml'), 'name: x\n');
  return dir;
}

describe('homesDir', () => {
  it('is $MSG_HOMES when set, else msg under the home directory', () => {
    expect(homesDir()).toBe(join(root, 'homes'));

    vi.stubEnv('MSG_HOMES', '');
    expect(homesDir()).toBe(join(root, 'user', 'msg'));

    vi.stubEnv('MSG_HOMES', undefined);
    expect(homesDir()).toBe(join(root, 'user', 'msg'));
  });
});

describe('listHomes', () => {
  it('gives the direct children that hold home.yml, sorted by name', () => {
    const work = home('homes', 'work');
    const personal = home('homes', 'personal');
    folder('homes', 'plain');
    home('homes', 'plain', 'nested');
    writeFileSync(join(root, 'homes', 'notes.txt'), '');

    expect(listHomes()).toEqual([personal, work]);
  });

  it('gives nothing when the homes folder does not exist', () => {
    expect(listHomes()).toEqual([]);
  });
});

describe('findCurrentHome', () => {
  it('gives the home around a folder deep inside it', () => {
    const work = home('homes', 'work');

    expect(findCurrentHome(folder('homes', 'work', 'web', 'docs', 'tasks'))).toBe(work);
  });

  it('gives nothing outside every home', () => {
    home('homes', 'work');

    expect(findCurrentHome(folder('code', 'web'))).toBeUndefined();
  });
});

describe('renderHome and readHome', () => {
  function roundTrip(written: Parameters<typeof renderHome>[0]) {
    const dir = folder('homes', 'work');
    writeFileSync(join(dir, 'home.yml'), renderHome(written));
    return { read: readHome(dir), text: readFileSync(join(dir, 'home.yml'), 'utf8') };
  }

  const identity = { name: 'work', gitName: 'Ada Lovelace', gitEmail: 'ada@work.example' };

  it('reads back the name, git name, email and alias', () => {
    const written = { ...identity, sshHost: 'github-work' };

    expect(roundTrip(written).read).toEqual(written);
  });

  it('writes no sshHost line without an alias', () => {
    const { read, text } = roundTrip(identity);

    expect(read).toEqual(identity);
    expect(text).not.toContain('sshHost');
  });
});
