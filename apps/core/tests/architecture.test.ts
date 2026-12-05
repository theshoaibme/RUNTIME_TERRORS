import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (full.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

const FORBIDDEN_IMPORT_PATTERNS = [
  /from\s+['"][^'"]*adapters/,
  /from\s+['"][^'"]*infrastructure/,
  /from\s+['"][^'"]*application/,
  /from\s+['"]hono/,
  /from\s+['"]bun:sqlite['"]/,
  /from\s+['"]postgres['"]/,
  /from\s+['"]node:/,
  /from\s+['"]zod['"]/,
  /from\s+['"]@kubernetes/,
  /from\s+['"]octokit/,
];

describe('Hexagonal Architecture Boundary (R19)', () => {
  it('domain core imports zero adapters, frameworks, database drivers, or node builtins', () => {
    const domainDir = resolve(import.meta.dir, '../src/domain');
    const files = collectTsFiles(domainDir);
    expect(files.length).toBeGreaterThan(5);

    const violations: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, 'utf-8');
      for (const pattern of FORBIDDEN_IMPORT_PATTERNS) {
        if (pattern.test(content)) {
          violations.push(`${file} matched forbidden pattern ${pattern}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
