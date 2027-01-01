import { UsageError } from '../core/errors';

export interface DashboardResult {
  readonly code: 0 | 1;
  readonly out: string[];
  readonly err: string[];
}

/** Serves the page of the homes. The server keeps msg running after this answers. */
export async function dashboard(
  positionals: string[],
  { port = '4321' }: { port?: string },
): Promise<DashboardResult> {
  if (positionals.length > 0) {
    throw new UsageError('dashboard takes only --port <number> — msg dashboard');
  }
  if (!/^\d+$/.test(port) || Number(port) > 65535) {
    throw new UsageError(`--port takes a number from 0 to 65535, not \`${port}\``);
  }

  // Loaded here, so that no other command waits for the server and what it uses.
  const { serve } = await import('../dashboard/server/main');
  try {
    return { code: 0, out: [`Msg homes is serving ${await serve(Number(port))}`], err: [] };
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'EADDRINUSE')) throw error;
    const taken = `error: port ${port} is taken — stop the program that uses it, or pick another with --port <number>`;
    return { code: 1, out: [], err: [taken] };
  }
}
