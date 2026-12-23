import { createHash } from 'node:crypto';

import { normalise } from './classify';
import record from './releasedVersions.json';

const RECORD: Readonly<Record<string, readonly string[]>> = record;

export function hashText(text: string): string {
  return createHash('sha256').update(normalise(text)).digest('hex');
}

/** Whether `text` is, unedited, a version that msg has released for this installed path. */
export function isReleased(path: string, text: string): boolean {
  return RECORD[path]?.includes(hashText(text)) ?? false;
}
