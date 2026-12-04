import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { t } from '@cha-bagan/i18n';
import { RecoveryLadderPanel } from '../src/components/RecoveryLadderPanel';
import { ScenarioRunner } from '../src/components/ScenarioRunner';
import { SliOverviewPanel } from '../src/components/SliOverviewPanel';
import { TopBar } from '../src/components/TopBar';
import { formatUtcPlus6 } from '../src/lib/api';

function collectTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsxFiles(full));
    else if (entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

describe('Web UI & AGENTS.md compliance', () => {
  it('formats UTC timestamps in UTC+6 (Asia/Dhaka)', () => {
    const formatted = formatUtcPlus6('2026-12-03T00:00:00.000Z');
    expect(formatted).toContain('06:00:00 +06:00');
  });

  it('has zero decorative border or shadow classes in apps/web/src', () => {
    const files = collectTsxFiles(resolve(import.meta.dir, '../src'));
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      const content = readFileSync(f, 'utf-8');
      expect(content).not.toMatch(/\bborder(-[a-z0-9]+)?\b/);
      expect(content).not.toMatch(/\bshadow(-[a-z0-9]+)?\b/);
    }
  });

  it('renders TopBar and ScenarioRunner in both English and Bangla', () => {
    for (const locale of ['en', 'bn'] as const) {
      const topHtml = renderToStaticMarkup(
        createElement(TopBar, {
          locale,
          onLocaleChange: () => {},
          role: 'sre-on-call',
          onRoleChange: () => {},
          roles: [{ id: 'sre-on-call', labelKey: 'role.sre' }],
          degradedReasons: [],
        })
      );
      expect(topHtml).toContain(t(locale, 'app.title'));
      expect(topHtml).toContain(t(locale, 'app.healthyStatus'));

      const scenHtml = renderToStaticMarkup(
        createElement(ScenarioRunner, {
          locale,
          scenarios: [{ id: 'A', name: 'Pool Collapse', category: 'baseline', description: 'Test' }],
          selected: 'A',
          onSelect: () => {},
          onReplay: () => {},
          onReset: () => {},
          loading: false,
        })
      );
      expect(scenHtml).toContain(t(locale, 'scenario.replay'));
    }
  });

  it('renders SliOverviewPanel and RecoveryLadderPanel with incident data', () => {
    const sliHtml = renderToStaticMarkup(
      createElement(SliOverviewPanel, {
        locale: 'en',
        sli: {
          serviceId: 'payments-api',
          objective: 0.999,
          windowDays: 30,
          userVisibleSli: 0.858,
          userVisibleErrorRate: 0.142,
          internalErrorRate: 0.142,
          retryAmplificationFactor: 1.0,
          singleWindowBurnRate5m: 142,
          errorBudgetRemainingPercent: 87.5,
          lowTrafficGuardTriggered: false,
          exclusionsApplied: [
            {
              ruleId: 'canary_route',
              ruleName: 'canary_route',
              descriptionKey: 'sli.exclusionCanary',
              removedCount: 0,
              sliWithoutExclusion: 0.858,
            },
          ],
          burnRateTiers: [
            {
              tier: 1,
              name: 'tier1',
              longWindowMinutes: 60,
              shortWindowMinutes: 5,
              longBurnRate: 142,
              shortBurnRate: 142,
              threshold: 14.4,
              severity: 'page',
              firing: true,
            },
          ],
        },
      })
    );
    expect(sliHtml).toContain('85.800%');
    expect(sliHtml).toContain('142x');

    const ladderHtml = renderToStaticMarkup(
      createElement(RecoveryLadderPanel, {
        locale: 'bn',
        role: 'platform-engineer',
        plan: {
          id: 'PLAN-INC-A',
          approvalState: 'pending',
          actions: [
            {
              id: 'ACT-1',
              action: 'roll_back',
              ladderLevel: 5,
              target: 'DestinationRule/ledger-service',
              idempotencyClass: 'non_idempotent',
              reversibility: 'reversible',
              blastRadiusScope: 'service',
              idempotencyKey: 'idem-1',
              requiresApproval: true,
              status: 'pending',
            },
          ],
        },
        incidentStatus: 'AWAITING_APPROVAL',
        onApprove: () => {},
        onReject: () => {},
        onExecute: () => {},
        onVerify: () => {},
        onClose: () => {},
        loading: false,
      })
    );
    expect(ladderHtml).toContain(t('bn', 'remediation.approve'));
    expect(ladderHtml).toContain('DestinationRule/ledger-service');
  });
});
