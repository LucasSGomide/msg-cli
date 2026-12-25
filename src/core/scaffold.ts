import { join } from 'node:path';

import { describeScaffold, type DescriptionOptions } from './description';
import { Recorder } from './fs';

export interface ScaffoldOptions extends DescriptionOptions {
  readonly root: string;
}

export function scaffold(options: ScaffoldOptions): Recorder {
  const rec = new Recorder(options.root);
  for (const entry of describeScaffold(options)) {
    rec.writeIfAbsent(join(options.root, entry.path), entry.candidates[0]);
  }
  return rec;
}
