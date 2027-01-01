import { UsageError } from '../core/errors';
import { open } from '../core/open';
import { GUIDE } from '../core/templates';

export interface GuideResult {
  readonly code: 0;
  readonly out: string[];
  readonly err: string[];
}

/** Opens the cheat sheet that ships with msg, so it always describes the msg that is installed. */
export async function guide(positionals: string[]): Promise<GuideResult> {
  if (positionals.length > 0) throw new UsageError('guide takes nothing after it — msg guide');
  const line = (await open(GUIDE))
    ? `opening ${GUIDE}`
    : `no browser could be started — open this file in one: ${GUIDE}`;
  return { code: 0, out: [line], err: [] };
}
