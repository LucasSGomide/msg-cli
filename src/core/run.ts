// How `msg build` runs a command of a project: through the shell, from the root of
// the code repository, with everything it prints kept in a log file.

import { spawnSync } from 'node:child_process';
import { closeSync, fstatSync, openSync, readSync, writeSync } from 'node:fs';
import { StringDecoder } from 'node:string_decoder';

export interface Ran {
  readonly ok: boolean;
  /** How it ended, in words that follow the command: `ended with exit code 1`. */
  readonly why: string;
  /** Whether it was told to stop, by a person or by the system, before it could end. */
  readonly interrupted: boolean;
  /** The folder it ran in. */
  readonly cwd: string;
  /** Where its output starts and ends in the log, in bytes. */
  readonly from: number;
  readonly to: number;
}

/** The exit codes a shell gives a command that a signal ended: 128 and the signal's number. */
const INTERRUPTED = new Set([130, 143]);

/**
 * Runs a command and adds what it prints to the log, however much that is. A
 * command that cannot start did not pass: `why` says so. It is given nothing on
 * its standard input, so it never waits for an answer.
 */
export function runLogged(command: string, cwd: string, log: string, note?: string): Ran {
  const fd = openSync(log, 'a');
  try {
    writeSync(fd, `\n$ ${command}${note === undefined ? '' : `\n# ${note}`}\n`);
    const from = fstatSync(fd).size;
    const { status, signal, error } = spawnSync(command, {
      cwd,
      shell: true,
      stdio: ['ignore', fd, fd],
    });
    const to = fstatSync(fd).size;
    const why = error
      ? `could not start: ${error.message}`
      : signal
        ? `was stopped by ${signal}`
        : status === 127
          ? 'could not start: the shell found no such command (exit code 127)'
          : status === 126
            ? 'could not start: the shell may not run it (exit code 126)'
            : status === 0
              ? 'passed'
              : `ended with exit code ${status}`;
    writeSync(fd, `\n[${why}]\n`);
    return {
      ok: !error && status === 0,
      why,
      interrupted: signal === 'SIGINT' || signal === 'SIGTERM' || INTERRUPTED.has(status ?? 0),
      cwd,
      from,
      to,
    };
  } finally {
    closeSync(fd);
  }
}

/** A path as one word of a shell command. */
export function quoted(word: string): string {
  if (/^[\w@%+=:,./-]+$/.test(word)) return word;
  return process.platform === 'win32'
    ? `"${word.replaceAll('"', '\\"')}"`
    : `'${word.replaceAll("'", "'\\''")}'`;
}

const NAMES_A_FAILURE = /fail|error|✗|×/i;
// The colours and the cursor moves a test runner prints for a terminal.
const ESCAPES = /\u001b\[[0-9;?]*[A-Za-z]/g;
const LINE_LIMIT = 200;
const CHUNK = 64 * 1024;

/** A line as proof holds it: with no colours, no blanks around it, and never longer than one needs. */
const plain = (line: string) => line.replace(ESCAPES, '').trim().slice(0, LINE_LIMIT);

/**
 * The line of a text that says best why a command failed: the first that names a
 * failure, else the last that is not blank. The first line of a hook or a script
 * is most often its name. Undefined when the text is blank.
 */
export function tellingLine(text: string): string | undefined {
  const lines = text.split('\n').map(plain).filter(Boolean);
  return lines.find((line) => NAMES_A_FAILURE.test(line)) ?? lines.at(-1);
}

/**
 * The same line of what a run printed, as proof of how it ended. The proof goes into
 * the home, so a file is named by its path in the repository. The log is read piece
 * by piece, so a run that printed megabytes costs no more memory than a short one.
 */
export function evidenceOf(log: string, { cwd, from, to }: Ran): string {
  const fd = openSync(log, 'r');
  const buffer = Buffer.alloc(CHUNK);
  const decoder = new StringDecoder('utf8');
  let rest = '';
  let last = '';
  /** Whether the line names a failure. Any line that is not blank becomes the last one seen. */
  const names = (written: string): boolean => {
    const line = plain(written.replaceAll(`${cwd}/`, ''));
    if (line !== '') last = line;
    return NAMES_A_FAILURE.test(line);
  };
  try {
    for (let at = from; at < to;) {
      const read = readSync(fd, buffer, 0, Math.min(CHUNK, to - at), at);
      if (read === 0) break;
      at += read;
      const lines = (rest + decoder.write(buffer.subarray(0, read))).split('\n');
      // A line with no end yet is kept for the next piece, up to a length no line needs.
      rest = (lines.pop() ?? '').slice(0, CHUNK);
      if (lines.some(names)) return last;
    }
    names(rest);
    return last || 'the run printed nothing';
  } finally {
    closeSync(fd);
  }
}
