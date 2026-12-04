import type { AuditStore, ChangeEvent } from '../../domain/ports';
import type { ChangeEventRecord } from '../../domain/types/telemetry';
import { loadOrGenerateScenario } from '../fixtures/fixture-generator';

export class MultiSourceChangeEventAdapter implements ChangeEvent {
  public readonly adapterName = 'multi-source-change-events';

  constructor(
    private readonly store: AuditStore,
    private readonly fixturesDir?: string,
    private readonly strictLiveMode = false
  ) {}

  async listChanges(params: {
    scenarioId?: string;
    repository?: string;
    path?: string;
    objectName?: string;
  }): Promise<{ changes: ChangeEventRecord[]; sourcesSearched: string[]; degraded?: boolean }> {
    const scenarioId = params.scenarioId ?? 'A';
    let bundle = await this.store.getTelemetryBundle(scenarioId);
    if (!bundle) {
      if (this.strictLiveMode) {
        return {
          changes: [],
          sourcesSearched: ['git', 'gitops', 'k8s_audit', 'feature_flag'],
        };
      }
      bundle = loadOrGenerateScenario(scenarioId, this.fixturesDir);
      await this.store.saveTelemetryBundle(bundle);
    }

    let changes = bundle.changes;
    if (params.repository) changes = changes.filter((c) => c.repository === params.repository);
    if (params.path) changes = changes.filter((c) => c.path === params.path);
    if (params.objectName) changes = changes.filter((c) => c.object_name === params.objectName);

    return {
      changes,
      sourcesSearched: ['git', 'gitops', 'k8s_audit', 'feature_flag'],
    };
  }
}
