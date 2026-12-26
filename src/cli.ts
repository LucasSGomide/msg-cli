import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { addRepo } from './commands/add-repo';
import { check } from './commands/check';
import { context, hookContext } from './commands/context';
import { homes } from './commands/homes';
import { init } from './commands/init';
import { setRemote } from './commands/set-remote';
import { status, statusAll } from './commands/status';
import { sync } from './commands/sync';
import { where } from './commands/where';
import { UsageError } from './core/areas';
import { withProject } from './core/projects';
import { isCancellation } from './prompts';
import { USAGE } from './usage';
import { readVersion } from './version';

/** 0 ok · 1 check failed · 2 usage error. */
export type ExitCode = 0 | 1 | 2;

const OPTIONS = {
  root: { type: 'string' },
  all: { type: 'boolean' },
  quiet: { type: 'boolean' },
  'git-name': { type: 'string' },
  'git-email': { type: 'string' },
  'ssh-host': { type: 'string' },
  remote: { type: 'string' },
  name: { type: 'string' },
  new: { type: 'boolean' },
  existing: { type: 'boolean' },
  shape: { type: 'string' },
  auth: { type: 'boolean' },
  'no-auth': { type: 'boolean' },
  seed: { type: 'boolean' },
  'no-seed': { type: 'boolean' },
  yes: { type: 'boolean', short: 'y' },
  check: { type: 'boolean' },
  short: { type: 'boolean' },
  hook: { type: 'string' },
} as const;

export async function run(argv: string[]): Promise<ExitCode> {
  const [command, ...rest] = argv;

  if (command === undefined || command === '-h' || command === '--help' || command === 'help') {
    process.stdout.write(USAGE);
    return 0;
  }
  if (command === '-v' || command === '--version' || command === 'version') {
    process.stdout.write(`${readVersion()}\n`);
    return 0;
  }

  try {
    const { values, positionals } = parseArgs({
      args: rest,
      options: OPTIONS,
      allowPositionals: true,
    });

    switch (command) {
      case 'add-repo':
        return emit(
          await addRepo(positionals[0], {
            name: values.name,
            new: values.new,
            existing: values.existing,
            shape: values.shape,
            auth: values.auth,
            noAuth: values['no-auth'],
            seed: values.seed,
            noSeed: values['no-seed'],
            yes: values.yes,
          }),
        );
      case 'check':
        return emit(withProject(resolveRoot(values.root), ({ folder }) => check(folder)));
      case 'context':
        return emit(
          values.hook === undefined
            ? context(resolveRoot(values.root), { short: values.short })
            : hookContext(resolveRoot(values.root), values.hook),
        );
      case 'homes':
        return emit(homes());
      case 'init':
        return emit(
          await init(positionals[0], {
            gitName: values['git-name'],
            gitEmail: values['git-email'],
            sshHost: values['ssh-host'],
            remote: values.remote,
            yes: values.yes,
          }),
        );
      case 'set-remote':
        return emit(setRemote(positionals[0]));
      case 'status':
        if (values.quiet && values.all) throw new UsageError('--quiet cannot be used with --all');
        return emit(
          values.all ? statusAll() : status(resolveRoot(values.root), { quiet: values.quiet }),
        );
      case 'sync':
        return emit(sync(resolveRoot(values.root), values.check === true));
      case 'where':
        return emit(where(resolveRoot(values.root)));
      default:
        process.stderr.write(`error: unknown command \`${command}\`\n\n${USAGE}`);
        return 2;
    }
  } catch (error) {
    if (isCancellation(error)) return 2;
    if (error instanceof UsageError) {
      process.stderr.write(`error: ${error.message}\n`);
      return 2;
    }
    // parseArgs throws for an unknown flag; that is a usage error too.
    if (
      error instanceof Error &&
      'code' in error &&
      String(error.code).startsWith('ERR_PARSE_ARGS')
    ) {
      process.stderr.write(`error: ${error.message}\n\n${USAGE}`);
      return 2;
    }
    throw error;
  }
}

function resolveRoot(root: string | undefined): string {
  return root ?? '.';
}

function emit(result: { code: number; out: string[]; err: string[] }): ExitCode {
  for (const line of result.out) process.stdout.write(`${line}\n`);
  for (const line of result.err) process.stderr.write(`${line}\n`);
  return result.code as ExitCode;
}

// Run only as a bin, never on import — otherwise a test that imports `run` also
// executes it against the test runner's own argv.
//
// realpath both sides: npm installs the bin as node_modules/.bin/msg, a symlink
// to this file. `import.meta.url` is already resolved but `process.argv[1]` is
// the symlink, so comparing them raw is false for every installed user and the
// CLI silently does nothing.
const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(realpathSync(entry)).href) {
  process.exitCode = await run(process.argv.slice(2));
}
