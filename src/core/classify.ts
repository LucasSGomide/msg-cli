/**
 * What removal will do with one path.
 *
 * - `remove` — the bytes on disk are ours, delete it
 * - `strip` — ours is a marked region inside a file the project owns
 * - `kept-modified` — the user changed it, so it is theirs now and stays
 * - `absent` — nothing there, which a partly removed workspace makes normal
 */
export type Outcome = 'remove' | 'strip' | 'kept-modified' | 'absent';

export function normalise(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}
