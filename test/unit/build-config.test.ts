import { describe, expect, it } from 'vitest';

import { readBuildConfig } from '../../src/core/build-config';

describe('readBuildConfig', () => {
  it('reads the checks in order, the test command, and each tier, with a default for a tier left out', () => {
    const config = readBuildConfig(
      [
        'target: main',
        'build:',
        '  checks: pnpm typecheck, node -e "a, b", pnpm build',
        '  test: pnpm vitest run',
        '  heavy: fable',
      ].join('\n'),
    );

    expect(config).toMatchObject({
      source: 'build',
      checks: ['pnpm typecheck', 'node -e "a, b"', 'pnpm build'],
      test: 'pnpm vitest run',
      models: { light: 'haiku', standard: 'sonnet', heavy: 'fable' },
    });
    expect([...config.set]).toEqual(['checks', 'test', 'heavy']);
  });

  it('keeps the quotes that are a part of a command, and drops a pair around a whole one', () => {
    const read = (...lines: string[]) =>
      readBuildConfig(['build:', ...lines.map((line) => `  ${line}`)].join('\n'));

    expect(
      read('checks: sh -c "npm test"', 'test: node --test --test-reporter="dot"'),
    ).toMatchObject({
      checks: ['sh -c "npm test"'],
      test: 'node --test --test-reporter="dot"',
      problems: [],
    });
    expect(read('checks: "npm test", \'sh -c "a, b"\', sh -c "say \\"a, b\\""').checks).toEqual([
      'npm test',
      'sh -c "a, b"',
      'sh -c "say \\"a, b\\""',
    ]);
  });

  it.each([
    ['build.checks', 'checks: npm test, sh -c "npm run lint'],
    ['build.test', "test: sh -c 'node --test"],
    // The comment starts inside the quotes, so the closing one is lost.
    ['build.checks', 'checks: node -e "1 # 2"'],
    ['build.checks', 'checks: [npm test, npm run lint'],
    ['build.checks', 'checks: npm test, npm run lint]'],
  ])('names %s when it cannot be read: `%s`', (key, line) => {
    const { problems } = readBuildConfig(`build:\n  ${line}\n`);

    expect(problems).toEqual([expect.stringContaining(key)]);
  });

  it('reads the old autopilot block only when the manifest holds no build block', () => {
    const old = ['autopilot:', '  checks: [npm test, "npm run lint"]', '  claude.light: sonnet'];

    expect(readBuildConfig(old.join('\n'))).toMatchObject({
      source: 'autopilot',
      checks: ['npm test', 'npm run lint'],
      test: undefined,
      models: { light: 'sonnet', standard: 'sonnet', heavy: 'opus' },
    });
    expect(readBuildConfig(['build:', ...old].join('\n'))).toMatchObject({
      source: 'build',
      checks: [],
    });
    expect(readBuildConfig('target: main\n')).toMatchObject({ source: 'none', checks: [] });
  });
});
