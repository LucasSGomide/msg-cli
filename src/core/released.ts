import { createHash } from 'node:crypto';

import { normalise } from './classify';
import record from './releasedVersions.json';

export interface PartFingerprint {
  readonly length: number;
  readonly sha256: string;
}

/** The text around a section's list of areas, which differs in every project. */
export interface SplitFingerprint {
  readonly before: PartFingerprint;
  readonly after: PartFingerprint;
}

/** The hash of a whole file or section, or the two parts of an instructions section. */
export type Fingerprint = string | SplitFingerprint;

const RECORD: Readonly<Record<string, readonly Fingerprint[]>> = record;

export function hashText(text: string): string {
  return createHash('sha256').update(normalise(text)).digest('hex');
}

/** Every released version of the file, or of msg's section in it, at this installed path. */
export function releasedVersions(path: string): readonly Fingerprint[] {
  return RECORD[path] ?? [];
}

/** Whether `text` is, unedited, a version that msg has released for this installed path. */
export function isReleased(path: string, text: string): boolean {
  return releasedVersions(path).includes(hashText(text));
}
