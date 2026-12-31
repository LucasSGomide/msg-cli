import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

import { parseSimpleYaml } from '../../templates/scripts/roadmap-sync.mjs';
import { dayOf, now } from '../core/clock';
import { UsageError } from '../core/errors';
import { Refusal } from '../core/git';
import { commitInHome } from '../core/home-commit';
import { readCommittingHome } from '../core/homes';
import {
  closedOn,
  IMPROVE_FILE,
  IMPROVE_SKILL,
  newRunDoc,
  openRun,
  readRun,
  runProgress,
  type ImproveRun,
} from '../core/improve';
import { isTableFile, type Config } from '../core/item';
import { MANIFEST } from '../core/manifest';
import { inProject, type Outcome } from '../core/planning';
import type { Project } from '../core/projects';
import { changesOf, runGit } from '../core/tree';
import { inspect } from './check';

/** `msg improve start` and `msg improve done`: open and close one pass over the documents. */
export function improve(root: string, args: readonly string[]): Outcome {
  const [action, ...more] = args;
  if ((action !== 'start' && action !== 'done') || more.length > 0) {
    throw new UsageError('improve takes one action — msg improve start, or msg improve done');
  }
  return inProject(root, action === 'start' ? start : done);
}

/** Writes the file of a new run. It never replaces what the home's history does not hold. */
function start(project: Project, cfg: Config): Outcome {
  if (!cfg.manifestPaths.some(({ block }) => block === 'standards' || block === 'areas')) {
    throw new Refusal(
      `error: ${MANIFEST} names no rule docs, so there is nothing to improve — name them under standards: naming, architecture, stack and design`,
    );
  }
  const last = readRun(cfg);
  if (last !== undefined) {
    if (last.started === undefined) {
      throw new Refusal(
        `error: ${last.path} was not written by msg, and a run would replace it — move it, then run this again`,
      );
    }
    if (!last.closed) {
      throw new Refusal(
        `error: an improve run is open since ${last.started}, ${runProgress(last)} — go on with ${IMPROVE_SKILL}, or delete ${last.path} to give it up`,
      );
    }
    if (changesOf(project.home).some(({ path }) => join(project.home, path) === last.path)) {
      throw new Refusal(
        `error: ${last.path} was changed after its run was closed, and a new run would replace it — commit it in the home, then run this again`,
      );
    }
  }

  const path = join(cfg.root, IMPROVE_FILE);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, newRunDoc(dayOf(now())));
  return { code: 0, out: [path], err: [] };
}

/** Closes the open run: every finding is settled, `msg check` passes, and the home holds the result. */
function done(project: Project, cfg: Config): Outcome {
  const run = openRun(cfg);
  if (run === undefined) {
    throw new Refusal('error: no improve run is open — msg improve start opens one');
  }
  const identity = readCommittingHome(project.home);

  const open = run.findings.filter((finding) => finding.open);
  if (run.strays.length > 0 || open.length > 0) {
    return {
      code: 1,
      out: [
        ...run.strays.map(
          (line) =>
            `  problem  ${run.file} line ${line} is no finding msg can count: one starts with - [ ] or - [x]`,
        ),
        ...open.map(({ line, text }) => `  open     ${run.file} line ${line}: ${text}`),
      ],
      err: [
        'error: the improve run has findings that are not settled — tick each one, or end it with (left: <reason>)',
      ],
    };
  }
  const { problems } = inspect(cfg.root);
  if (problems.length > 0) {
    const count = problems.length === 1 ? '1 problem' : `${problems.length} problems`;
    return {
      code: 1,
      out: problems.map((problem) => `  problem  ${problem}`),
      err: [`error: the improve run cannot be closed — msg check finds ${count}`],
    };
  }

  const original = readFileSync(run.path);
  let parts: ReturnType<typeof partChanges>;
  try {
    writeFileSync(run.path, closedOn(original.toString(), dayOf(now())));
    parts = partChanges(project, cfg, run);
    commitInHome(project.home, parts.own, "docs: improve the project's documents", identity);
  } catch (error) {
    // A refusal leaves the run open.
    writeFileSync(run.path, original);
    throw error;
  }

  const count = run.findings.length;
  const ticked = run.findings.filter((finding) => finding.ticked).length;
  return {
    code: 0,
    out: [
      `closed the improve run: ${count} finding${count === 1 ? '' : 's'}, ${ticked} ticked and ${count - ticked} left`,
      ...parts.own.map((path) => `  commit   ${cfg.rel(path)}`),
      ...parts.others.map((path) => {
        const why = isTableFile(cfg, path)
          ? 'it is a table file, which msg commits no more'
          : 'it changed, and no ticked finding names it';
        return `  skipped  ${cfg.rel(path)}: ${why}`;
      }),
    ],
    err: [],
  };
}

/**
 * What changed in the home since its last commit, in two parts. A run's own files
 * are its file, the manifest, each rule doc the manifest names or named before the
 * run, and each file a ticked finding names, a table file never. Any other change
 * in the project may be another session's, half written: it stays as it is.
 */
function partChanges(
  { home, folder }: Project,
  cfg: Config,
  run: ImproveRun,
): { own: string[]; others: string[] } {
  const manifest = join(cfg.root, MANIFEST);
  const before = runGit(home, ['show', `HEAD:${relative(home, manifest).split(sep).join('/')}`]);
  const docs = [readFileSync(manifest, 'utf8'), before.code === 0 ? before.out.toString() : '']
    .flatMap(ruleDocs)
    .map((doc) => join(cfg.root, doc));
  const fixed = new Set([run.path, manifest, ...docs]);
  const settled = run.findings.filter((finding) => finding.ticked).map(({ text }) => text);

  const changed = [...new Set(changesOf(home).map(({ path }) => join(home, path)))];
  const isOwn = (path: string) =>
    !isTableFile(cfg, path) &&
    (fixed.has(path) ||
      (path.startsWith(folder + sep) && settled.some((text) => text.includes(cfg.rel(path)))));
  return {
    own: changed.filter(isOwn),
    others: changed.filter((path) => path.startsWith(folder + sep) && !isOwn(path)),
  };
}

/** The rule docs a manifest names: the standards, and the areas of an older one. */
function ruleDocs(manifest: string): string[] {
  const raw = parseSimpleYaml(manifest.replace(/\r\n?/g, '\n'));
  return ['standards', 'areas'].flatMap((name) => {
    const block = raw.get(name);
    return block instanceof Map ? [...block.values()] : [];
  });
}
