import { t, type Locale } from '@cha-bagan/i18n';
import { useCallback, useEffect, useState } from 'react';
import { AgentControlPanel, type AutonomyLevelOption, type TrajectoryStepView } from './components/AgentControlPanel';
import { AttributionEvidencePanel, type AttributionView } from './components/AttributionEvidencePanel';
import { BlastRadiusPanel, type BlastRadiusView, type LocalizedMessageView } from './components/BlastRadiusPanel';
import { DecisionHistoryTimeline, type HistoryEventView } from './components/DecisionHistoryTimeline';
import {
  LiveObservabilityPanel,
  type AlertView,
  type CalibrationSummaryView,
  type PlatformMetricsView,
} from './components/LiveObservabilityPanel';
import { RecoveryLadderPanel, type PirView, type RemediationPlanView } from './components/RecoveryLadderPanel';
import { ScenarioRunner, type ScenarioItem } from './components/ScenarioRunner';
import { SliOverviewPanel, type SliReportView } from './components/SliOverviewPanel';
import { TopBar, type Role, type RoleOption } from './components/TopBar';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card';
import { Tabs, TabsList, TabsTrigger } from './components/ui/tabs';
import { apiFetch } from './lib/api';

interface IncidentDetail {
  id: string;
  scenarioId: string;
  serviceId: string;
  summary: string;
  severity: string;
  severityReason: string | LocalizedMessageView;
  status: string;
  autonomyLevel: string;
  sliReport: SliReportView;
  attribution: AttributionView | null;
  blastRadius: BlastRadiusView;
  plan: RemediationPlanView | null;
  clarificationPrompt?: string;
}

interface ServiceOption {
  id: string;
  name: string;
  ownerTeam: string;
  onEdgePath: boolean;
  objective: number;
  latencyThresholdMs: number;
  windowDays: number;
  defaultRoutes?: string[];
  defaultJourneys?: string[];
}

interface PlatformConfigView {
  defaultRole: string;
  defaultScenarioId: string;
  roles: RoleOption[];
  autonomyLevels: AutonomyLevelOption[];
  controlPlaneKinds: string[];
  adapterOptions?: {
    reasoning: string[];
    remediation: string[];
    metrics: string[];
  };
  objectiveBounds?: { min: number; max: number; step: number };
}

export function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [role, setRole] = useState<Role>('');
  const [platformConfig, setPlatformConfig] = useState<PlatformConfigView | null>(null);
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [scenarios, setScenarios] = useState<ScenarioItem[]>([]);
  const [selectedScenario, setSelectedScenario] = useState('');
  const [incidents, setIncidents] = useState<IncidentDetail[]>([]);
  const [activeIncidentId, setActiveIncidentId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEventView[]>([]);
  const [trajectory, setTrajectory] = useState<TrajectoryStepView[]>([]);
  const [alerts, setAlerts] = useState<AlertView[]>([]);
  const [platformMetrics, setPlatformMetrics] = useState<PlatformMetricsView | undefined>(undefined);
  const [outboxQueued, setOutboxQueued] = useState(0);
  const [pir, setPir] = useState<PirView | null>(null);
  const [sloExportYaml, setSloExportYaml] = useState<string | null>(null);
  const [degradedReasons, setDegradedReasons] = useState<string[]>([]);
  const [killSwitchActive, setKillSwitchActive] = useState(false);
  const [calibration, setCalibration] = useState<CalibrationSummaryView>({
    total: 0,
    attributionPrecision: 1,
    correctAbstentionRate: 1,
    evidencePathValidityRate: 1,
  });
  const [adapters, setAdapters] = useState({
    metrics: 'fixture',
    remediation: 'simulated',
    reasoning: 'rules',
  });
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'agent' | 'observability'>('overview');

  const refreshAll = useCallback(async () => {
    try {
      const [cfgRes, svcRes, scenRes, incRes, alertRes, calRes, adpRes, ksRes] = await Promise.all([
        apiFetch<PlatformConfigView>('/config/platform', { lang: locale }),
        apiFetch<{ services: ServiceOption[] }>('/services', { lang: locale }),
        apiFetch<{ scenarios: ScenarioItem[] }>('/scenarios', { lang: locale }),
        apiFetch<{ incidents: IncidentDetail[] }>('/incidents', { lang: locale }),
        apiFetch<{
          alerts: AlertView[];
          platform: PlatformMetricsView & { degradedReasons: string[] };
          outboxQueued: number;
        }>('/alerts', {
          lang: locale,
        }),
        apiFetch<{ summary: CalibrationSummaryView }>('/calibration', { lang: locale }),
        apiFetch<{ adapters: { metrics: string; remediation: string; reasoning: string } }>(
          '/adapter-switch',
          { lang: locale }
        ),
        apiFetch<{ killSwitchActive: boolean }>('/agent/kill-switch', { lang: locale }),
      ]);
      setPlatformConfig(cfgRes);
      setServices(svcRes.services);
      setRole((prev) => prev || cfgRes.defaultRole);
      setSelectedScenario((prev) => prev || cfgRes.defaultScenarioId || scenRes.scenarios[0]?.id || '');
      setScenarios(scenRes.scenarios);
      setIncidents(incRes.incidents);
      setAlerts(alertRes.alerts);
      setPlatformMetrics(alertRes.platform);
      setOutboxQueued(alertRes.outboxQueued ?? 0);
      setDegradedReasons(alertRes.platform.degradedReasons ?? []);
      setCalibration(calRes.summary);
      setAdapters(adpRes.adapters);
      setKillSwitchActive(ksRes.killSwitchActive);

      const targetId =
        activeIncidentId && incRes.incidents.some((i) => i.id === activeIncidentId)
          ? activeIncidentId
          : incRes.incidents[0]?.id ?? null;
      setActiveIncidentId(targetId);

      if (targetId) {
        const detail = await apiFetch<{
          incident: IncidentDetail;
          history: HistoryEventView[];
          trajectory: TrajectoryStepView[];
        }>(`/incidents/${targetId}`, { lang: locale });
        setHistory(detail.history);
        setTrajectory(detail.trajectory);
      } else {
        setHistory([]);
        setTrajectory([]);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : t(locale, 'error.loadFailed'));
    }
  }, [activeIncidentId, locale]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshAll]);

  const activeIncident = incidents.find((i) => i.id === activeIncidentId) ?? null;

  async function runAction(fn: () => Promise<unknown>) {
    setLoading(true);
    setErrorBanner(null);
    try {
      await fn();
      await refreshAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : t(locale, 'error.operationFailed'));
      await refreshAll();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <TopBar
        locale={locale}
        onLocaleChange={setLocale}
        role={role}
        onRoleChange={setRole}
        roles={platformConfig?.roles}
        degradedReasons={degradedReasons}
      />

      <main className="mx-auto max-w-7xl space-y-4 px-6 py-6">
        {errorBanner && (
          <div className="rounded-md bg-red-100 px-4 py-3 text-xs text-red-900">
            {errorBanner}
          </div>
        )}

        <ScenarioRunner
          locale={locale}
          scenarios={scenarios}
          selected={selectedScenario}
          onSelect={setSelectedScenario}
          loading={loading}
          onReplay={() =>
            runAction(async () => {
              const res = await apiFetch<{ incidents: IncidentDetail[] }>(
                `/scenarios/${selectedScenario}/replay`,
                { method: 'POST', body: JSON.stringify({}), lang: locale }
              );
              if (res.incidents[0]) setActiveIncidentId(res.incidents[0].id);
            })
          }
          onReset={() =>
            runAction(() => apiFetch('/admin/reset', { method: 'POST', lang: locale }))
          }
        />

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'overview' | 'agent' | 'observability')}>
          <TabsList>
            <TabsTrigger value="overview">{t(locale, 'nav.overview')}</TabsTrigger>
            <TabsTrigger value="agent">{t(locale, 'nav.agent')}</TabsTrigger>
            <TabsTrigger value="observability">{t(locale, 'nav.observability')}</TabsTrigger>
          </TabsList>
        </Tabs>

        {incidents.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{t(locale, 'incident.listTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {incidents.map((inc) => (
                <Button
                  key={inc.id}
                  size="sm"
                  variant={inc.id === activeIncidentId ? 'default' : 'secondary'}
                  onClick={() => setActiveIncidentId(inc.id)}
                >
                  {inc.id} · <Badge className="ml-1" variant={inc.severity === 'SEV-1' ? 'destructive' : 'warning'}>{inc.severity}</Badge> · {inc.status}
                </Button>
              ))}
            </CardContent>
          </Card>
        )}

        {activeTab === 'observability' ? (
          <LiveObservabilityPanel
            locale={locale}
            alerts={alerts}
            platformMetrics={platformMetrics}
            outboxQueued={outboxQueued}
            services={services}
            calibration={calibration}
            adapters={adapters}
            adapterOptions={platformConfig?.adapterOptions}
            onSwitchAdapter={(key, value) =>
              runAction(() =>
                apiFetch('/adapter-switch', {
                  method: 'POST',
                  body: JSON.stringify({ [key]: value }),
                  lang: locale,
                })
              )
            }
          />
        ) : !activeIncident ? (
          <Card>
            <CardContent>
              <p className="text-sm text-slate-600">{t(locale, 'incident.none')}</p>
            </CardContent>
          </Card>
        ) : activeTab === 'agent' ? (
          <AgentControlPanel
            locale={locale}
            autonomyLevel={activeIncident.autonomyLevel}
            autonomyLevels={platformConfig?.autonomyLevels}
            killSwitchActive={killSwitchActive}
            trajectory={trajectory}
            onChangeAutonomy={(level) =>
              runAction(() =>
                apiFetch(`/incidents/${activeIncident.id}/agent/autonomy`, {
                  method: 'POST',
                  body: JSON.stringify({ level, actor: role }),
                  lang: locale,
                })
              )
            }
            onToggleKillSwitch={(active) =>
              runAction(() =>
                apiFetch('/agent/kill-switch', {
                  method: 'POST',
                  body: JSON.stringify({ active, actor: role }),
                  lang: locale,
                })
              )
            }
            onRunAgent={() =>
              runAction(() =>
                apiFetch(`/incidents/${activeIncident.id}/agent/run`, {
                  method: 'POST',
                  lang: locale,
                })
              )
            }
            onTakeover={() =>
              runAction(() =>
                apiFetch(`/incidents/${activeIncident.id}/agent/takeover`, {
                  method: 'POST',
                  body: JSON.stringify({ actor: role, role }),
                  lang: locale,
                })
              )
            }
          />
        ) : (
          <div className="space-y-4">
            <SliOverviewPanel
              locale={locale}
              sli={activeIncident.sliReport}
              objectiveBounds={platformConfig?.objectiveBounds}
              onRecomputeObjective={(objective) =>
                runAction(() => {
                  const updatedServices = services.map((s) =>
                    s.id === activeIncident.serviceId ? { ...s, objective } : s
                  );
                  return apiFetch(`/scenarios/${activeIncident.scenarioId}/replay`, {
                    method: 'POST',
                    body: JSON.stringify({
                      services: updatedServices.length > 0 ? updatedServices : undefined,
                    }),
                    lang: locale,
                  });
                })
              }
              onExportSlo={(format) =>
                runAction(async () => {
                  const base = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4001';
                  const res = await fetch(
                    `${base}/slo/export?format=${format}&service=${activeIncident.serviceId}`
                  );
                  if (res.ok) {
                    setSloExportYaml(await res.text());
                  }
                })
              }
            />
            {sloExportYaml && (
              <pre className="overflow-x-auto rounded-md bg-slate-900 p-3 text-xs text-slate-100">
                {sloExportYaml}
              </pre>
            )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <AttributionEvidencePanel
                key={activeIncident.id}
                locale={locale}
                serviceId={activeIncident.serviceId}
                incidentStatus={activeIncident.status}
                clarificationPrompt={activeIncident.clarificationPrompt}
                controlPlaneKinds={platformConfig?.controlPlaneKinds}
                attribution={activeIncident.attribution}
                onConfirm={(payload) =>
                  runAction(() =>
                    apiFetch(`/incidents/${activeIncident.id}/attribution`, {
                      method: 'POST',
                      body: JSON.stringify({ ...payload, actor: role, role }),
                      lang: locale,
                    })
                  )
                }
                onDecline={() =>
                  runAction(() =>
                    apiFetch(`/incidents/${activeIncident.id}/attribution`, {
                      method: 'POST',
                      body: JSON.stringify({
                        object_kind: '',
                        object_name: '',
                        field: '',
                        previous_value: '',
                        current_value: '',
                        change_event: '',
                        ruled_out: [],
                        decline: true,
                        actor: role,
                        role,
                      }),
                      lang: locale,
                    })
                  )
                }
                onAnswerClarification={(answer) =>
                  runAction(() =>
                    apiFetch(`/incidents/${activeIncident.id}/clarification`, {
                      method: 'POST',
                      body: JSON.stringify({ answer, actor: role, role }),
                      lang: locale,
                    })
                  )
                }
              />

              <BlastRadiusPanel
                locale={locale}
                severity={activeIncident.severity}
                severityReason={activeIncident.severityReason}
                blast={activeIncident.blastRadius}
              />
            </div>

            <RecoveryLadderPanel
              locale={locale}
              incidentStatus={activeIncident.status}
              plan={activeIncident.plan}
              pir={pir}
              onApprove={(planId) =>
                runAction(() =>
                  apiFetch(`/incidents/${activeIncident.id}/approvals`, {
                    method: 'POST',
                    body: JSON.stringify({ plan_id: planId, decision: 'approve', actor: role, role }),
                    lang: locale,
                  })
                )
              }
              onReject={(planId) =>
                runAction(() =>
                  apiFetch(`/incidents/${activeIncident.id}/approvals`, {
                    method: 'POST',
                    body: JSON.stringify({ plan_id: planId, decision: 'reject', actor: role, role }),
                    lang: locale,
                  })
                )
              }
              onEscalate={(planId) =>
                runAction(() =>
                  apiFetch(`/incidents/${activeIncident.id}/approvals`, {
                    method: 'POST',
                    body: JSON.stringify({ plan_id: planId, decision: 'escalate', actor: role, role }),
                    lang: locale,
                  })
                )
              }
              onExecute={(planId, actionId, action, target, key) =>
                runAction(() =>
                  apiFetch(`/incidents/${activeIncident.id}/actions`, {
                    method: 'POST',
                    body: JSON.stringify({
                      plan_id: planId,
                      action_id: actionId,
                      action,
                      target,
                      actor: role,
                      role,
                      idempotency_key: key,
                    }),
                    lang: locale,
                  })
                )
              }
              onEditPlan={(planId, actions) =>
                runAction(() =>
                  apiFetch(`/incidents/${activeIncident.id}/plans/${planId}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ actions, actor: role, role }),
                    lang: locale,
                  })
                )
              }
              onVerify={() =>
                runAction(() =>
                  apiFetch(`/incidents/${activeIncident.id}/verification`, {
                    method: 'POST',
                    body: JSON.stringify({
                      cause_removed: true,
                      symptom_resolved: true,
                      actor: role,
                      note: t(locale, 'incident.service.verifiedRecovered'),
                    }),
                    lang: locale,
                  })
                )
              }
              onClose={() =>
                runAction(() =>
                  apiFetch(`/incidents/${activeIncident.id}/closure`, {
                    method: 'POST',
                    body: JSON.stringify({
                      actor: role,
                      recovery_summary: t(locale, 'incident.service.verifiedClosed'),
                    }),
                    lang: locale,
                  })
                )
              }
              onReopen={() =>
                runAction(() =>
                  apiFetch(`/incidents/${activeIncident.id}/reopen`, {
                    method: 'POST',
                    body: JSON.stringify({ actor: role, reason: t(locale, 'incident.service.operatorReopen') }),
                    lang: locale,
                  })
                )
              }
              onGeneratePir={() =>
                runAction(async () => {
                  const res = await apiFetch<{ pir: PirView }>(
                    `/incidents/${activeIncident.id}/pir`,
                    {
                      method: 'POST',
                      body: JSON.stringify({ actor: role, role }),
                      lang: locale,
                    }
                  );
                  setPir(res.pir);
                })
              }
              onSelfRollback={() =>
                runAction(() =>
                  apiFetch(`/incidents/${activeIncident.id}/self-rollback`, {
                    method: 'POST',
                    body: JSON.stringify({ actor: role, role }),
                    lang: locale,
                  })
                )
              }
            />

            <DecisionHistoryTimeline locale={locale} events={history} />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
