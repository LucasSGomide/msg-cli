import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { build } from './commands/build';
import { check } from './commands/check';
import { context, hookContext } from './commands/context';
import { dashboard } from './commands/dashboard';
import { done } from './commands/done';
import { fix } from './commands/fix';
import { gh } from './commands/gh';
import { guard } from './commands/guard';
import { guide } from './commands/guide';
import { homes } from './commands/homes';
import { hotfix } from './commands/hotfix';
import { improve } from './commands/improve';
import { init } from './commands/init';
import { item } from './commands/item';
import { link } from './commands/link';
import { newProject } from './commands/new';
import { next } from './commands/next';
import { runDoc } from './commands/run-doc';
import { setRemote } from './commands/set-remote';
import { ship } from './commands/ship';
import { status, statusAll } from './commands/status';
import { sync } from './commands/sync';
import { task } from './commands/task';
import { where } from './commands/where';
import { UsageError } from './core/errors';
import { withProject } from './core/projects';
import { isCancellation } from './prompts';
import { USAGE } from './usage';
import { readVersion } from './version';

/** 0 ok · 1 check failed · 2 usage error. `msg gh` gives the exit code of gh. */
export type ExitCode = number;

const OPTIONS = {
  root: { type: 'string' },
  all: { type: 'boolean' },
  quiet: { type: 'boolean' },
  'git-name': { type: 'string' },
  'git-email': { type: 'string' },
  'ssh-host': { type: 'string' },
  'gh-account': { type: 'string' },
  remote: { type: 'string' },
  name: { type: 'string' },
  target: { type: 'string' },
  start: { type: 'string' },
  parts: { type: 'string' },
  auth: { type: 'boolean' },
  'no-auth': { type: 'boolean' },
  database: { type: 'string' },
  region: { type: 'string' },
  stages: { type: 'string' },
  yes: { type: 'boolean', short: 'y' },
  check: { type: 'boolean' },
  short: { type: 'boolean' },
  hook: { type: 'string' },
  kind: { type: 'string' },
  tier: { type: 'string' },
  'depends-on': { type: 'string' },
  json: { type: 'boolean' },
  none: { type: 'string' },
  artifact: { type: 'string' },
  by: { type: 'string' },
  unattended: { type: 'boolean' },
  summary: { type: 'string' },
  done: { type: 'string' },
  verdict: { type: 'string' },
  retry: { type: 'boolean' },
  anyway: { type: 'boolean' },
  merge: { type: 'boolean' },
  note: { type: 'string' },
  question: { type: 'string' },
  port: { type: 'string' },
  origin: { type: 'string' },
} as const;

/** What `msg new` is told about a project. `msg link` reads it from the repository. */
const NEW_ONLY = ['start', 'parts', 'auth', 'no-auth', 'database', 'region', 'stages'] as const;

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
    // Every argument is for gh, so none is read here.
    if (command === 'gh') return emit(gh(rest));

    const { values, positionals } = parseArgs({
      args: command === 'build' ? withStandardInput(rest) : rest,
      options: OPTIONS,
      allowPositionals: true,
    });

    switch (command) {
      case 'build':
        return emit(
          build(resolveRoot(values.root), positionals, {
            json: values.json,
            done: values.done,
            verdict: values.verdict,
            retry: values.retry,
          }),
        );
      case 'check':
        return emit(
          withProject(resolveRoot(values.root), ({ folder }) =>
            check(folder, { json: values.json }),
          ),
        );
      case 'context':
        return emit(
          values.hook === undefined
            ? context(resolveRoot(values.root), { short: values.short })
            : hookContext(resolveRoot(values.root), values.hook),
        );
      case 'dashboard':
        return emit(await dashboard(positionals, { port: values.port, origin: values.origin }));
      case 'done':
        return emit(
          done(resolveRoot(values.root), positionals, {
            none: values.none,
            artifact: values.artifact,
            by: values.by,
            unattended: values.unattended,
            summary: values.summary,
          }),
        );
      case 'exploration':
      case 'prompt':
        return emit(
          runDoc(command, resolveRoot(values.root), positionals, {
            note: values.note,
            json: values.json,
            question: values.question,
          }),
        );
      case 'fix':
        return emit(fix(resolveRoot(values.root), positionals, { tier: values.tier }));
      case 'guard':
        return emit(guard(resolveRoot(values.root), positionals));
      case 'guide':
        return emit(await guide(positionals));
      case 'homes':
        return emit(homes());
      case 'hotfix':
        return emit(hotfix(resolveRoot(values.root), positionals));
      case 'improve':
        return emit(improve(resolveRoot(values.root), positionals));
      case 'init':
        return emit(
          await init(positionals[0], {
            gitName: values['git-name'],
            gitEmail: values['git-email'],
            sshHost: values['ssh-host'],
            ghAccount: values['gh-account'],
            remote: values.remote,
            yes: values.yes,
          }),
        );
      case 'item':
        return emit(
          item(resolveRoot(values.root), positionals, {
            kind: values.kind,
            dependsOn: values['depends-on'],
          }),
        );
      case 'link': {
        const stray = NEW_ONLY.find((flag) => values[flag] !== undefined);
        if (stray !== undefined) {
          throw new UsageError(
            `--${stray} describes a project that msg new starts — msg link reads a repository that exists, leave it out`,
          );
        }
        return emit(
          await link(onePath('link', positionals), {
            name: values.name,
            target: values.target,
            yes: values.yes,
          }),
        );
      }
      case 'new':
        if (values.target !== undefined) {
          throw new UsageError(
            '--target is for msg link — msg new takes the branch of the repository, main when it creates one',
          );
        }
        return emit(
          await newProject(onePath('new', positionals), {
            name: values.name,
            start: values.start,
            parts: values.parts,
            auth: values.auth,
            noAuth: values['no-auth'],
            database: values.database,
            region: values.region,
            stages: values.stages,
            yes: values.yes,
          }),
        );
      case 'next':
        return emit(next(resolveRoot(values.root), positionals, { json: values.json }));
      case 'set-remote':
        return emit(setRemote(positionals[0]));
      case 'ship':
        return emit(
          ship(resolveRoot(values.root), positionals, {
            anyway: values.anyway,
            merge: values.merge,
          }),
        );
      case 'status': {
        // Each says how to print, so no two go together.
        const [one, other] = (['quiet', 'json', 'all'] as const).filter((flag) => values[flag]);
        if (other !== undefined) throw new UsageError(`--${one} cannot be used with --${other}`);
        return emit(
          values.all
            ? statusAll()
            : status(resolveRoot(values.root), { quiet: values.quiet, json: values.json }),
        );
      }
      case 'sync':
        if (values.check) {
          throw new UsageError('sync takes no --check — msg check reports what is wrong');
        }
        return emit(sync(resolveRoot(values.root)));
      case 'task':
        return emit(
          task(resolveRoot(values.root), positionals, {
            tier: values.tier,
            kind: values.kind,
            dependsOn: values['depends-on'],
          }),
        );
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

/** `--verdict` with nothing after it reads standard input, as `--verdict -` does. */
function withStandardInput(args: string[]): string[] {
  return args.map((arg, index) => {
    const next = args[index + 1];
    return arg === '--verdict' && (next === undefined || /^-./.test(next)) ? '--verdict=-' : arg;
  });
}

function onePath(command: string, positionals: string[]): string | undefined {
  if (positionals.length > 1) {
    throw new UsageError(`${command} takes one path — put a path that holds a space in quotes`);
  }
  return positionals[0];
}

function resolveRoot(root: string | undefined): string {
  return root ?? '.';
}

function emit(result: { code: number; out: string[]; err: string[] }): ExitCode {
  for (const line of result.out) process.stdout.write(`${line}\n`);
  for (const line of result.err) process.stderr.write(`${line}\n`);
  return result.code;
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
