import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

export function proofInputs(repo) {
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
  const revision = git('rev-parse', 'HEAD').trim();
  // Compare actual working bytes, including edits to already-dirty tests and seed files.
  const digest = createHash('sha256');
  for (const file of git('ls-files', '-z').split('\0')) {
    if (file) digest.update(`${file}\0${hash(join(repo, file))}`);
  }
  return {
    revision,
    dirty: !!git('status', '--porcelain'),
    trackedSha256: digest.digest('hex'),
  };
}

export function assertSameInputs(start, end) {
  if (start.revision !== end.revision) throw new Error('Git HEAD changed during proof');
  if (start.trackedSha256 !== end.trackedSha256 || start.dirty !== end.dirty) {
    throw new Error('Source inputs changed during proof');
  }
}
