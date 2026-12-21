// Runs on `npm install` (the "prepare" script). Points git at the repo's own hooks
// so the commit-message rule applies to everyone. Does nothing outside a git checkout.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

if (!existsSync('.git')) {
  console.log('install-hooks: not a git checkout, skipped.');
  process.exit(0);
}

try {
  execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'inherit' });
  console.log('install-hooks: git now uses .githooks/');
} catch (error) {
  console.warn(`install-hooks: could not set core.hooksPath (${error.message}). Run: git config core.hooksPath .githooks`);
}
