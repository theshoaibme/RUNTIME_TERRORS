/**
 * Writes the demonstration fixtures in the Appendix A format.
 *
 *   bun run scripts/generate-fixtures.ts
 *
 * Output: fixtures/index.json and one scenario-<ID>.compact.json per scenario
 * (A–H at the root, the Part II corrected A, advanced I–P and agentic Q–R).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeAppendixAFixture } from '../apps/core/src/adapters/fixtures/appendix-a-format';
import { generateScenario, SCENARIO_CATALOG } from '../apps/core/src/adapters/fixtures/fixture-generator';

const FIXTURES_DIR = join(import.meta.dir, '..', 'fixtures');
/** Appendix A window: 2026-12-03T02:00:00+06:00 to 02:05:00+06:00 (BST). */
const WINDOW_END = '2026-12-03T02:05:00+06:00';
const REQUEST_RATE_PER_SECOND = 100;

const SUBDIRECTORY_BY_ID: Record<string, string> = {
  I: 'advanced', J: 'advanced', K: 'advanced', L: 'advanced',
  M: 'advanced', N: 'advanced', O: 'advanced', P: 'advanced',
  Q: 'agentic', R: 'agentic',
};
const CORRECTED_IDS = ['A'];

function writeScenario(id: string, subdirectory: string) {
  const bundle = generateScenario(id, new Date(WINDOW_END).getTime());
  const fixture = encodeAppendixAFixture(bundle);
  const directory = join(FIXTURES_DIR, subdirectory);
  mkdirSync(directory, { recursive: true });
  const file = join(subdirectory, `scenario-${id}.compact.json`);
  writeFileSync(join(FIXTURES_DIR, file), `${JSON.stringify(fixture)}\n`, 'utf-8');
  return {
    file,
    counts: {
      request_observations: bundle.requests.length,
      metric_series: bundle.metrics.length,
      log_lines: bundle.logs.length,
      trace_spans: bundle.spans.length,
      config_revisions: bundle.changes.length,
    },
  };
}

const scenarios = SCENARIO_CATALOG.map((descriptor) => {
  const written = writeScenario(descriptor.id, SUBDIRECTORY_BY_ID[descriptor.id] ?? '');
  return { id: descriptor.id, title: descriptor.name, category: descriptor.category, description: descriptor.description, ...written };
});
const corrected = CORRECTED_IDS.map((id) => ({ id, ...writeScenario(id, 'corrected') }));

const index = {
  window: { start: '2026-12-03T02:00:00+06:00', end: WINDOW_END },
  request_rate_per_second: REQUEST_RATE_PER_SECOND,
  scenarios,
  corrected,
};
writeFileSync(join(FIXTURES_DIR, 'index.json'), `${JSON.stringify(index, null, 2)}\n`, 'utf-8');
console.log(`Wrote ${scenarios.length + corrected.length} fixtures to ${FIXTURES_DIR}`);
