import { cancel, confirm, isCancel, select, text } from '@clack/prompts';

import type { Database } from './core/standards';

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

export async function askStart(): Promise<'opinionated' | 'empty'> {
  return unwrap(
    await select({
      message: 'How do you want to start?',
      initialValue: 'opinionated' as const,
      options: [
        {
          value: 'opinionated' as const,
          label: 'Opinionated',
          hint: "msg's standards: SST on AWS, NestJS, React, test first",
        },
        {
          value: 'empty' as const,
          label: 'Empty',
          hint: 'four empty standards docs, your own rules',
        },
      ],
    }),
  );
}

const PARTS = [
  { value: 'api' as const, label: 'API' },
  { value: 'web' as const, label: 'Web' },
  { value: 'both' as const, label: 'Both' },
];

/** Offers a web app alone only when `web` is true: it has no database. */
export async function askParts(web: boolean): Promise<'api' | 'web' | 'both'> {
  return unwrap(
    await select({
      message: 'What is the project?',
      initialValue: 'both' as const,
      options: PARTS.filter(({ value }) => web || value !== 'web'),
    }),
  );
}

export async function askSignIn(): Promise<boolean> {
  return unwrap(await confirm({ message: 'Does it have sign-in?', initialValue: true }));
}

export async function askDatabase(): Promise<Database> {
  return unwrap(
    await select({
      message: 'Which database?',
      initialValue: 'neon' as const,
      options: [
        { value: 'neon' as const, label: 'Neon', hint: 'Postgres on Neon, through Drizzle' },
        {
          value: 'dynamodb' as const,
          label: 'DynamoDB',
          hint: 'DynamoDB, researched and not yet proven by a project',
        },
        { value: 'none' as const, label: 'None' },
      ],
    }),
  );
}

export function askRegion(fallback: string): Promise<string> {
  return askText('Which AWS region?', fallback);
}

export function askStages(fallback: string): Promise<string> {
  return askText('Which stages?', fallback);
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
