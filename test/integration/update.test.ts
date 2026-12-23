import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { init } from '../../src/commands/init';
import { uninstall } from '../../src/commands/uninstall';
import { update } from '../../src/commands/update';
import { getHarness, HARNESSES, type Harness } from '../../src/core/harness';
import { readProjectTemplate } from '../../src/core/templates';

const VERSION = '9.9.9';
const ENGINE = 'scripts/roadmap-sync.mjs';
const CLAUDE_HOOK = '.claude/hooks/branch-guard-pre.sh';
const CODEX_HOOK = '.codex/hooks/branch-guard-pre.sh';
const SKILL = '.claude/skills/msg-commit/SKILL.md';
const AGENT = '.codex/agents/msg-implementer.toml';
const CLAUDE_CONFIG = '.claude/settings.json';
const CODEX_CONFIG = '.codex/hooks.json';
const NOTHING_TO_DO = '  nothing to do — the project is already up to date';

const released = (name: string): string =>
  readFileSync(fileURLToPath(new URL(`../fixtures/released/${name}`, import.meta.url)), 'utf8');
const oldHook = released('branch-guard-pre.sh');
const oldEngine = released('roadmap-sync.mjs');

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function scaffolded(): Promise<string> {
  const root = mkdtempSync(join(tmpdir(), 'msg-update-'));
  dirs.push(root);
  await init({ root, harness: 'claude,codex', shape: 'docs-only', seed: false }, VERSION);
  return root;
}

const read = (root: string, path: string): string => readFileSync(join(root, path), 'utf8');
const write = (root: string, path: string, text: string): void =>
  writeFileSync(join(root, path), text, 'utf8');
const mode = (root: string, path: string): number => statSync(join(root, path)).mode & 0o777;

/** Every file with its mode and content. */
function snapshot(root: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((path) => statSync(join(root, path)).isFile())
      .sort()
      .map((path) => [path, `${mode(root, path)} ${read(root, path)}`]),
  );
}

function recordVersion(root: string, line: string): void {
  write(root, 'project.yml', read(root, 'project.yml').replace(/^msg_version:.*\n/m, line));
}

/** Leaves the project with one file to create, two to update and one to keep. */
function makeOutdated(root: string): void {
  rmSync(join(root, CODEX_HOOK));
  write(root, ENGINE, oldEngine);
  write(root, SKILL, 'an old skill\n');
  write(root, CLAUDE_HOOK, `${oldHook}# mine\n`);
}

describe('update', () => {
  it.each([
    ['LF', (text: string) => text],
    ['CRLF', (text: string) => text.replaceAll('\n', '\r\n')],
  ])('replaces older released hooks and engine with %s line endings', async (_ending, endings) => {
    const root = await scaffolded();
    const current = snapshot(root);
    write(root, CLAUDE_HOOK, endings(oldHook));
    write(root, CODEX_HOOK, endings(getHarness('codex').renderText(oldHook)));
    write(root, ENGINE, endings(oldEngine));
    for (const hook of [CLAUDE_HOOK, CODEX_HOOK]) chmodSync(join(root, hook), 0o644);

    const result = update({ root }, VERSION);

    expect(result.code).toBe(0);
    expect(result.out.sort()).toEqual(
      [
        ...[CLAUDE_HOOK, CODEX_HOOK, ENGINE].map((path) => `  updated ${path}`),
        `  ${VERSION} → ${VERSION}`,
      ].sort(),
    );
    expect(snapshot(root)).toEqual(current);
    expect(mode(root, CLAUDE_HOOK)).toBe(0o755);
    expect(mode(root, CODEX_HOOK)).toBe(0o755);
  });

  it('keeps an edited hook and an edited engine, and says why', async () => {
    const root = await scaffolded();
    write(root, CLAUDE_HOOK, `${oldHook}# mine\n`);
    write(root, ENGINE, `${oldEngine}// mine\n`);
    const before = snapshot(root);

    const result = update({ root }, VERSION);

    expect(result.code).toBe(0);
    for (const path of [CLAUDE_HOOK, ENGINE]) {
      expect(result.out).toContain(
        `  kept    ${path} — you changed it — to take msg's version, delete it and run msg update again`,
      );
    }
    expect(snapshot(root)).toEqual(before);
  });

  it('creates what is missing and replaces a changed skill and agent', async () => {
    const root = await scaffolded();
    const current = snapshot(root);
    const missingSkill = '.agents/skills/msg-commit';
    const missingAgent = '.claude/agents/msg-implementer.md';
    for (const path of [CLAUDE_HOOK, ENGINE, missingSkill, missingAgent]) {
      rmSync(join(root, path), { recursive: true });
    }
    write(root, SKILL, 'changed\n');
    write(root, AGENT, 'changed\n');

    const result = update({ root }, VERSION);

    expect(result.out.sort()).toEqual(
      [
        `  created ${CLAUDE_HOOK}`,
        `  created ${ENGINE}`,
        `  created ${missingSkill}/SKILL.md`,
        `  created ${missingAgent}`,
        `  updated ${SKILL}`,
        `  updated ${AGENT}`,
        `  ${VERSION} → ${VERSION}`,
      ].sort(),
    );
    expect(snapshot(root)).toEqual(current);
    expect(mode(root, CLAUDE_HOOK)).toBe(0o755);
  });

  it("adds missing hook entries and keeps the owner's settings", async () => {
    const root = await scaffolded();
    const mine = { matcher: 'Read', hooks: [{ type: 'command', command: 'echo mine' }] };
    for (const path of [CLAUDE_CONFIG, CODEX_CONFIG]) {
      write(root, path, JSON.stringify({ model: 'opus', hooks: { PreToolUse: [mine] } }));
    }

    const result = update({ root }, VERSION);

    for (const [path, harness] of [
      [CLAUDE_CONFIG, 'claude'],
      [CODEX_CONFIG, 'codex'],
    ] as const) {
      expect(result.out).toContain(`  updated ${path}`);
      const config = JSON.parse(read(root, path));
      expect(config.model).toBe('opus');
      expect(config.hooks.PreToolUse).toContainEqual(mine);
      for (const { event, matcher, command } of getHarness(harness).hookDefinitions) {
        const group = config.hooks[event].find(
          (candidate: { matcher: string }) => candidate.matcher === matcher,
        );
        expect(group.hooks).toContainEqual({ type: 'command', command });
      }
    }
  });

  it('keeps a hook configuration that is not valid JSON', async () => {
    const root = await scaffolded();
    write(root, CLAUDE_CONFIG, '{ "model": "opus", // mine\n');

    const result = update({ root }, VERSION);

    expect(result.code).toBe(0);
    expect(read(root, CLAUDE_CONFIG)).toBe('{ "model": "opus", // mine\n');
    const line = result.out.find((candidate) => candidate.includes(CLAUDE_CONFIG));
    expect(line).toMatch(/^ {2}kept {4}.*correct it and run msg update again$/);
    expect(line).not.toContain('delete');
  });

  it("leaves the project's documents and the shared files alone", async () => {
    const root = await scaffolded();
    for (const path of ['docs/naming.md', 'docs/roadmap/README.md', 'docs/requirements.md']) {
      rmSync(join(root, path));
    }
    for (const path of ['CLAUDE.md', 'AGENTS.md', 'Makefile']) write(root, path, 'mine\n');
    const before = snapshot(root);
    rmSync(join(root, CLAUDE_HOOK));

    update({ root }, VERSION);

    expect(snapshot(root)).toEqual(before);
  });

  it('prints the same file lines on a dry run and writes nothing', async () => {
    const root = await scaffolded();
    makeOutdated(root);
    const before = snapshot(root);

    const dry = update({ root, dryRun: true }, VERSION);
    expect(snapshot(root)).toEqual(before);
    const real = update({ root }, VERSION);

    expect(dry.out.at(-1)).toBe('  dry run — nothing was written');
    expect(real.out).toHaveLength(5);
    expect(dry.out.slice(0, -1)).toEqual(real.out);
  });

  it('has nothing to do on a second run', async () => {
    const root = await scaffolded();
    makeOutdated(root);
    update({ root }, VERSION);
    const after = snapshot(root);

    const second = update({ root }, VERSION);

    expect(second.out.at(-1)).toBe(NOTHING_TO_DO);
    expect(snapshot(root)).toEqual(after);
  });

  it('refuses an unknown harness with the message of uninstall', async () => {
    const root = await scaffolded();
    makeOutdated(root);
    write(
      root,
      'project.yml',
      read(root, 'project.yml').replace(/^harnesses:.*$/m, 'harnesses: [cursor]'),
    );
    const before = snapshot(root);

    const result = update({ root }, VERSION);

    expect(result.code).toBe(1);
    expect(result.err).toEqual((await uninstall({ root, yes: true }, VERSION)).err);
    expect(result.err.join()).toContain("unknown harnesses 'cursor'");
    expect(snapshot(root)).toEqual(before);
  });

  it('records the running version and ends with the old and the new one', async () => {
    const root = await scaffolded();
    recordVersion(root, 'msg_version: 0.1.0\n');
    write(root, ENGINE, oldEngine);

    const result = update({ root }, VERSION);

    expect(read(root, 'project.yml')).toContain(`\nmsg_version: ${VERSION}\n`);
    expect(result.out).toEqual([
      `  updated ${ENGINE}`,
      '  updated project.yml',
      `  0.1.0 → ${VERSION}`,
    ]);
  });

  it('leaves a project that uninstall can remove, except for an edited hook', async () => {
    const root = await scaffolded();
    recordVersion(root, 'msg_version: 0.1.0\n');
    write(root, ENGINE, oldEngine);
    write(root, CLAUDE_HOOK, `${oldHook}# mine\n`);
    update({ root }, VERSION);

    const result = await uninstall({ root, yes: true }, VERSION);

    expect(result.code).toBe(0);
    expect(existsSync(join(root, ENGINE))).toBe(false);
    expect(read(root, CLAUDE_HOOK)).toBe(`${oldHook}# mine\n`);
  });

  it('fills in a missing requirementsFile key without creating the file', async () => {
    const root = await scaffolded();
    const current = read(root, 'project.yml');
    write(root, 'project.yml', current.replace(/^requirementsFile:.*\n/m, ''));
    rmSync(join(root, 'docs/requirements.md'));

    const result = update({ root }, VERSION);

    expect(result.out).toContain('  updated project.yml');
    expect(read(root, 'project.yml')).toMatch(/^requirementsFile: docs\/requirements\.md$/m);
    expect(existsSync(join(root, 'docs/requirements.md'))).toBe(false);
  });

  it('reports a manifest with no recorded version as unknown', async () => {
    const root = await scaffolded();
    recordVersion(root, '');

    const result = update({ root }, VERSION);

    expect(result.out.at(-1)).toBe(`  unknown → ${VERSION}`);
  });

  it('shows the version change on a dry run, and has nothing to do after the real one', async () => {
    const root = await scaffolded();
    recordVersion(root, 'msg_version: 0.1.0\n');
    const before = snapshot(root);

    const dry = update({ root, dryRun: true }, VERSION);

    expect(dry.out).toEqual([
      '  updated project.yml',
      `  0.1.0 → ${VERSION}`,
      '  dry run — nothing was written',
    ]);
    expect(snapshot(root)).toEqual(before);

    update({ root }, VERSION);
    const after = snapshot(root);
    const second = update({ root }, VERSION);

    expect(second.out).toEqual([NOTHING_TO_DO]);
    expect(snapshot(root)).toEqual(after);
  });

  it('leaves project.yml as it was when another write fails', async () => {
    const root = await scaffolded();
    recordVersion(root, 'msg_version: 0.1.0\n');
    const before = read(root, 'project.yml');
    // A file where the engine's folder belongs makes that write fail, even as root.
    rmSync(join(root, 'scripts'), { recursive: true });
    write(root, 'scripts', '');

    expect(() => update({ root }, VERSION)).toThrow();
    expect(read(root, 'project.yml')).toBe(before);
  });

  it.each([
    ['10.0.0', VERSION],
    ['0.10.0', '0.9.0'],
  ])('refuses to step back from %s to %s', async (recorded, running) => {
    const root = await scaffolded();
    makeOutdated(root);
    recordVersion(root, `msg_version: ${recorded}\n`);
    const before = snapshot(root);

    const result = update({ root }, running);

    expect(result.code).toBe(1);
    expect(result.out).toEqual([]);
    expect(result.err).toEqual([
      `error: this project is on msg ${recorded}, newer than the ${running} that is running — update msg first`,
    ]);
    expect(snapshot(root)).toEqual(before);
  });
});

describe('update on the msg sections in shared files', () => {
  const AREAS = '- **Design** — `docs/design.md`\n- **Naming** — `docs/naming.md`';
  const EDITED =
    "you changed the msg section — to take msg's version, delete it, markers included, and run msg init";
  const ABSENT = 'no msg section here — run msg init to add it';

  const render = (template: string, harness: Harness, areas: string): string =>
    getHarness(harness).renderText(template).trim().replace('{{areas}}', areas);
  const oldSection = (harness: Harness = 'claude', areas = AREAS): string =>
    render(released('claude-block.md'), harness, areas);
  const currentSection = (harness: Harness = 'claude', areas = AREAS): string =>
    render(readProjectTemplate('claude-block.md'), harness, areas);
  const crlf = (text: string): string => text.replaceAll('\n', '\r\n');

  it("replaces the text around the areas and keeps the owner's text after them", async () => {
    const root = await scaffolded();
    const areas = '- **Billing** — `docs/billing.md`\n\n**My rules**\n\n- Ask me  \n\n\n- Twice';
    for (const harness of HARNESSES) {
      write(root, getHarness(harness).instructionsPath, `${oldSection(harness, areas)}\n`);
    }

    const result = update({ root }, VERSION);

    expect(result.out).toEqual([
      '  updated CLAUDE.md',
      '  updated AGENTS.md',
      `  ${VERSION} → ${VERSION}`,
    ]);
    for (const harness of HARNESSES) {
      expect(read(root, getHarness(harness).instructionsPath)).toBe(
        `${currentSection(harness, areas)}\n`,
      );
    }
  });

  it.each([
    ['LF', (text: string) => text],
    ['CRLF', crlf],
  ])(
    'keeps every byte outside the markers and %s line endings inside',
    async (_ending, endings) => {
      const root = await scaffolded();
      const around = (section: string): string =>
        `# Mine\r\n\n\n${endings(section)} same line\n\r\n## After\r\nno newline at the end`;
      write(root, 'CLAUDE.md', around(oldSection()));

      update({ root }, VERSION);

      expect(read(root, 'CLAUDE.md')).toBe(around(currentSection()));
    },
  );

  it('keeps a file that is not valid UTF-8', async () => {
    const root = await scaffolded();
    const bytes = Buffer.concat([Buffer.from([0xe9, 0x0a]), Buffer.from(oldSection())]);
    writeFileSync(join(root, 'CLAUDE.md'), bytes);

    const result = update({ root }, VERSION);

    expect(result.out).toContain('  kept    CLAUDE.md — msg cannot read it as UTF-8 text');
    expect(readFileSync(join(root, 'CLAUDE.md')).equals(bytes)).toBe(true);
  });

  it.each([
    ['before', 'Read it before', 'Read it after'],
    ['after', 'fail on a stale table', 'fail on an old table'],
  ])('keeps a section with a word changed %s the areas', async (_part, from, to) => {
    const root = await scaffolded();
    const edited = oldSection().replace(from, to);
    expect(edited).not.toBe(oldSection());
    write(root, 'CLAUDE.md', edited);

    const result = update({ root }, VERSION);

    expect(result.out).toContain(`  kept    CLAUDE.md — ${EDITED}`);
    expect(read(root, 'CLAUDE.md')).toBe(edited);
  });

  it('adds no section and creates no file, and names msg init', async () => {
    const root = await scaffolded();
    write(root, 'CLAUDE.md', 'mine\n');
    rmSync(join(root, 'AGENTS.md'));
    rmSync(join(root, 'Makefile'));
    const before = snapshot(root);

    const result = update({ root }, VERSION);

    expect(result.code).toBe(0);
    expect(result.out).toEqual([
      ...['Makefile', 'CLAUDE.md', 'AGENTS.md'].map((path) => `  kept    ${path} — ${ABSENT}`),
      NOTHING_TO_DO,
    ]);
    expect(snapshot(root)).toEqual(before);
  });

  it('says to delete a Makefile target without markers, which msg init would take for its own', async () => {
    const root = await scaffolded();
    const unmarked = read(root, 'Makefile').replace(/^# --- msg-roadmap:.*\n/gm, '');
    write(root, 'Makefile', unmarked);

    const result = update({ root }, VERSION);

    expect(result.code).toBe(0);
    expect(result.out).toEqual([
      "  kept    Makefile — its roadmap-sync target has no msg markers — to take msg's version, delete the roadmap-sync and roadmap-check targets and run msg init",
      NOTHING_TO_DO,
    ]);
    expect(read(root, 'Makefile')).toBe(unmarked);

    write(root, 'Makefile', 'mine:\n\ttrue\n');
    await init({ root, harness: 'claude,codex', shape: 'docs-only', seed: false }, VERSION);
    expect(update({ root }, VERSION).out).toEqual([NOTHING_TO_DO]);
  });

  it('writes nothing on a dry run, and has nothing to do after the real one', async () => {
    const root = await scaffolded();
    write(root, 'CLAUDE.md', oldSection());
    write(root, 'AGENTS.md', 'mine\n');
    const before = snapshot(root);

    const dry = update({ root, dryRun: true }, VERSION);
    expect(snapshot(root)).toEqual(before);
    const real = update({ root }, VERSION);
    const after = snapshot(root);
    const second = update({ root }, VERSION);

    expect(real.out).toContain('  updated CLAUDE.md');
    expect(dry.out).toEqual([...real.out, '  dry run — nothing was written']);
    expect(second.out).toEqual([`  kept    AGENTS.md — ${ABSENT}`, NOTHING_TO_DO]);
    expect(snapshot(root)).toEqual(after);
  });

  it("leaves a section that uninstall removes from between the owner's text", async () => {
    const root = await scaffolded();
    write(root, 'CLAUDE.md', `# Mine\n\n${oldSection()}\n\n## After\n`);
    update({ root }, VERSION);

    await uninstall({ root, yes: true }, VERSION);

    expect(read(root, 'CLAUDE.md')).toBe('# Mine\n\n\n## After\n');
  });
});

describe('update on a skills-only install', () => {
  const COMMIT = '.claude/skills/msg-commit/SKILL.md';
  const REVIEW = '.agents/skills/msg-code-review/SKILL.md';

  /** A different portable skill for each harness, and nothing else. */
  async function skillsOnly(): Promise<string> {
    const root = mkdtempSync(join(tmpdir(), 'msg-update-'));
    dirs.push(root);
    for (const [harness, skills] of [
      ['claude', 'msg-commit'],
      ['codex', 'msg-code-review'],
    ] as const) {
      await init({ root, harness, skills, shape: 'skills-only', noGitignore: true }, VERSION);
    }
    return root;
  }

  const outdate = (root: string): void => {
    for (const path of [COMMIT, REVIEW]) write(root, path, 'an old skill\n');
  };

  it('refreshes each skill where it is and adds nothing else', async () => {
    const root = await skillsOnly();
    const current = snapshot(root);
    outdate(root);

    const result = update({ root }, VERSION);

    expect(result.code).toBe(0);
    expect(snapshot(root)).toEqual(current);
  });

  it('creates a missing file that a present skill ships beside its SKILL.md', async () => {
    const root = await skillsOnly();
    const current = snapshot(root);
    const beside = Object.keys(current).find(
      (path) => path.startsWith('.agents/skills/msg-code-review/') && path !== REVIEW,
    )!;
    rmSync(join(root, beside));

    const result = update({ root }, VERSION);

    expect(result.out).toEqual([`  created ${beside}`]);
    expect(snapshot(root)).toEqual(current);
  });

  it('lists the refreshed files with no version line, then has nothing to do', async () => {
    const root = await skillsOnly();
    outdate(root);

    expect(update({ root }, VERSION).out).toEqual([`  updated ${COMMIT}`, `  updated ${REVIEW}`]);
    expect(update({ root }, VERSION).out).toEqual([NOTHING_TO_DO]);
  });

  it('prints the same file lines on a dry run and writes nothing', async () => {
    const root = await skillsOnly();
    outdate(root);
    const before = snapshot(root);

    const dry = update({ root, dryRun: true }, VERSION);
    expect(snapshot(root)).toEqual(before);
    const real = update({ root }, VERSION);

    expect(dry.out).toEqual([...real.out, '  dry run — nothing was written']);
  });

  it('refuses a folder where msg installed nothing, and names msg init', () => {
    const root = mkdtempSync(join(tmpdir(), 'msg-update-'));
    dirs.push(root);

    const result = update({ root }, VERSION);

    expect(result).toEqual({
      code: 1,
      out: [],
      err: ['error: nothing here was installed by msg — run msg init'],
    });
    expect(readdirSync(root)).toEqual([]);
  });
});
