import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { SKILLS_DIR } from '../../src/core/templates';

describe('the msg-setup skill', () => {
  it('no longer claims msg_version goes unread', () => {
    const text = readFileSync(join(SKILLS_DIR, 'msg-setup', 'SKILL.md'), 'utf8');
    expect(text).not.toMatch(/Nothing reads it/);
    expect(text).toContain('msg uninstall');
  });
});
