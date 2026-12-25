import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readSshHosts } from '../../src/core/sshConfig';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'msg-ssh-config-'));
  vi.stubEnv('HOME', root);
  vi.stubEnv('MSG_HOMES', join(root, 'homes'));
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  mkdirSync(join(root, '.ssh'));
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

function config(...lines: string[]): void {
  writeFileSync(join(root, '.ssh', 'config'), `${lines.join('\n')}\n`);
}

describe('readSshHosts', () => {
  it('lists the hosts that are one plain name, in file order', () => {
    config(
      'Host zeta',
      'Host *',
      'Host git-?',
      'Host !private',
      'Host one two',
      '# Host commented',
      'host lower # a comment',
      '  HOST = "upper"',
      'Host=alpha',
    );

    expect([...readSshHosts().keys()]).toEqual(['zeta', 'lower', 'upper', 'alpha']);
  });

  it('gives none when the file is missing', () => {
    expect(readSshHosts().size).toBe(0);
  });

  it('gives the first HostName of the block of each host', () => {
    writeFileSync(join(root, '.ssh', 'more'), 'HostName included.example\n');
    config(
      'HostName top.example',
      'Host work',
      '  User git',
      '  hostname first.example',
      '  HostName second.example',
      'Host before-host',
      'Host *',
      '  HostName any.example',
      'Host before-match',
      'Match all',
      '  HostName matched.example',
      'Host including',
      `  Include ${join(root, '.ssh', 'more')}`,
    );

    expect([...readSshHosts()]).toEqual([
      ['work', 'first.example'],
      ['before-host', undefined],
      ['before-match', undefined],
      ['including', undefined],
    ]);
  });
});
