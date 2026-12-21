// CI guardrails that keep ProofLine's verdicts trustworthy.
//   1. packages/engine imports nothing from Forge (blueprint rule 2).
//   2. The word "bypass" never appears in UI or function code (team wording rule).
// Usage: node scripts/check-purity.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;

function sourceFiles(dir) {
  let out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch (error) {
    if (error.code === 'ENOENT') return out;
    throw error;
  }
  for (const name of entries) {
    if (name === 'node_modules' || name === 'dist') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out = out.concat(sourceFiles(path));
    else if (SOURCE.test(name)) out.push(path);
  }
  return out;
}

const checks = [
  {
    name: 'engine imports nothing from Forge',
    dirs: ['packages/engine/src'],
    pattern: /@forge\//,
    hint: 'Move Forge calls out of packages/engine into src/.'
  },
  {
    name: 'no "bypass" wording in UI or function code',
    dirs: ['packages/ui/src', 'src'],
    pattern: /bypass/i,
    hint: 'Use the reason text from verdict.ts instead.'
  }
];

let failed = false;
for (const check of checks) {
  const hits = [];
  for (const dir of check.dirs) {
    for (const file of sourceFiles(join(root, dir))) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          if (check.pattern.test(line)) hits.push(`${relative(root, file)}:${index + 1}`);
        });
    }
  }
  if (hits.length > 0) {
    failed = true;
    console.error(`FAIL ${check.name}\n  ${hits.join('\n  ')}\n  ${check.hint}`);
  } else {
    console.log(`ok   ${check.name}`);
  }
}

process.exit(failed ? 1 : 0);
