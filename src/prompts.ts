import { cancel, confirm, isCancel, select, text } from '@clack/prompts';

import type { Shape } from './core/shapes';

export function isInteractive(): boolean {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

/**
 * Ctrl-C returns a sentinel that must be handled. Bailing out here is what makes
 * a cancelled command write nothing at all rather than half a tree.
 */
class Cancelled extends Error {}

function unwrap<T>(value: T | symbol): T {
  if (isCancel(value)) {
    cancel('Nothing was written.');
    throw new Cancelled();
  }
  return value;
}

export function isCancellation(error: unknown): boolean {
  return error instanceof Cancelled;
}

export async function askNewProject(unborn: boolean): Promise<boolean> {
  const answer = await select({
    message: 'Is this repository new or existing?',
    initialValue: unborn ? 'new' : 'existing',
    options: [
      { value: 'new', label: 'New', hint: 'you choose its shape' },
      { value: 'existing', label: 'Existing', hint: 'its shape is read from the code' },
    ],
  });
  return unwrap(answer) === 'new';
}

export async function askShape(detected: Shape): Promise<Shape> {
  return unwrap(
    await select({
      message: 'What shape is this project?',
      initialValue: detected,
      options: [
        { value: 'api' as const, label: 'API', hint: 'back-end, API stack, naming' },
        { value: 'web' as const, label: 'Web', hint: 'front-end, web stack, design, naming' },
        { value: 'both' as const, label: 'Both', hint: 'every area' },
        { value: 'docs-only' as const, label: 'Docs only', hint: 'design, naming' },
      ],
    }),
  );
}

/**
 * Asked only for a shape that could have a session — see `supportsAuth`. Yes is
 * the default because the seeded stack assumes it; saying no drops the area
 * entirely rather than seeding an "auth: none" doc nobody would maintain.
 */
export async function askAuth(): Promise<boolean> {
  return unwrap(
    await confirm({
      message: 'Does this project need auth?',
      active: 'Yes — sessions, guards, sign-in',
      inactive: 'No — nothing to sign in to',
      initialValue: true,
    }),
  );
}

export async function askSeed(): Promise<boolean> {
  return unwrap(
    await confirm({
      message: 'Seed the rule docs with the opinionated defaults?',
      active: 'Seed them',
      inactive: 'Leave them empty',
      initialValue: false,
    }),
  );
}

export function askHomeName(): Promise<string> {
  return askText('Name of the home?');
}

export function askGitName(reported: string): Promise<string> {
  return askText('Git name to commit with?', reported);
}

export function askGitEmail(reported: string): Promise<string> {
  return askText('Git email to commit with?', reported);
}

export async function askSshHost(aliases: readonly string[]): Promise<string> {
  return unwrap(
    await select({
      message: 'SSH alias to push through?',
      options: ['none', ...aliases].map((value) => ({ value, label: value })),
    }),
  );
}

export async function askRemote(): Promise<string> {
  return unwrap(
    await text({
      message: 'Address of a remote copy? Leave empty to stay local only.',
      // Also what the terminal shows for an empty answer, which is `undefined` without it.
      placeholder: 'local only',
      defaultValue: '',
    }),
  );
}

export function askProjectName(fallback: string): Promise<string> {
  return askText('Name of the project?', fallback);
}

async function askText(message: string, initialValue?: string): Promise<string> {
  // Without a defaultValue, an empty answer comes back as undefined.
  return unwrap(await text({ message, initialValue, defaultValue: '' }));
}
