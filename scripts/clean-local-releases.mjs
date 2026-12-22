import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync, realpathSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Remove old working-tree ZIPs only. Git history and remote releases stay intact.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const directory = join(root, 'extension', 'releases');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const split = value => value ? value.split(/\r?\n/) : [];
const pattern = /^Takhfifsanj_(\d+\.\d+\.\d+)_(Chrome|Firefox)\.zip$/;
const files = readdirSync(directory).flatMap(name => {
  const match = name.match(pattern);
  return match ? [{ name, version: match[1], path: `extension/releases/${name}` }] : [];
});
const compare = (a, b) => {
  const left = a.split('.').map(Number), right = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return right[i] - left[i];
  return 0;
};
const keep = new Set([...new Set(files.map(file => file.version))].sort(compare).slice(0, 2));
const tracked = new Set(split(git('ls-files', '--', 'extension/releases')));
const changed = new Set([
  ...split(git('diff', '--name-only', '--', 'extension/releases')),
  ...split(git('diff', '--cached', '--name-only', '--', 'extension/releases')),
]);
const candidates = files.filter(file => !keep.has(file.version) && tracked.has(file.path) && !changed.has(file.path)
  && lstatSync(join(directory, file.name)).isFile()
  && dirname(realpathSync(join(directory, file.name))) === realpathSync(directory));
console.log(`Keeping local versions: ${[...keep].join(', ')}`);
console.log(`${candidates.length} old tracked ZIPs eligible for local removal.`);
if (process.argv.includes('--apply')) {
  // Mark these paths locally so Git does not stage their absence on the next push.
  for (const file of candidates) {
    git('update-index', '--skip-worktree', '--', file.path);
    unlinkSync(join(directory, file.name));
  }
  console.log('Removed eligible local ZIPs. Remote files and releases were unchanged.');
} else {
  console.log('Dry run. Use --apply after publishing a release.');
}
