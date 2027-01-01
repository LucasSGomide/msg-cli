import { UsageError } from '../core/errors';

export interface DashboardResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

/** The parser of Node drops a path, a name before an `@` and more without a word, so the text is checked too. */
const ADDRESS = /^https?:\/\/(\[[\da-f:.]+\]|[^\s:/?#@\\]+)(:\d+)?\/?$/i;

/** The address as a browser writes it in the header `Origin`. */
function readOrigin(address: string): string {
  if (!ADDRESS.test(address) || !URL.canParse(address)) {
    throw new UsageError(
      `--origin takes an http or https address with no path, such as https://laptop.example.ts.net, not \`${address}\``,
    );
  }
  return new URL(address).origin;
}

/** Serves the page of the homes. The server keeps msg running after this answers. */
export async function dashboard(
  positionals: string[],
  { port = '4321', origin }: { port?: string; origin?: string },
): Promise<DashboardResult> {
  if (positionals.length > 0) {
    throw new UsageError(
      'dashboard takes only --port <number>, and --origin <address> to answer a page opened there too — msg dashboard',
    );
  }
  if (!/^\d+$/.test(port) || Number(port) > 65535) {
    throw new UsageError(`--port takes a number from 0 to 65535, not \`${port}\``);
  }
  const given = origin === undefined ? undefined : readOrigin(origin);

  // Loaded here, so that no other command waits for the server and what it uses.
  const { serve } = await import('../dashboard/server/main');
  try {
    const out = [`Msg homes is serving ${await serve(Number(port), given)}`];
    if (given !== undefined) out.push(`It also answers a page opened at ${given}`);
    return { code: 0, out, err: [] };
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'EADDRINUSE')) throw error;
    const taken = `error: port ${port} is taken — stop the program that uses it, or pick another with --port <number>`;
    return { code: 1, out: [], err: [taken] };
  }
}
