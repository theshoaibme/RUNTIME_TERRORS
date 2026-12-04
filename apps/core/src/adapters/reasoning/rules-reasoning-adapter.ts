import { t } from '@cha-bagan/i18n';
import { correlateEvidenceAndAttribute } from '../../domain/attribution/correlator';
import type { Reasoning, ReasoningInput, ReasoningOutput } from '../../domain/ports';

export class RulesReasoningAdapter implements Reasoning {
  public readonly adapterName = 'rules';

  async analyze(input: ReasoningInput): Promise<ReasoningOutput> {
    const start = Date.now();

    const correlated = correlateEvidenceAndAttribute({
      serviceId: input.serviceId,
      metrics: input.metrics,
      logs: input.logs,
      spans: input.spans,
      changes: input.changes,
      sourcesSearched: ['git', 'gitops', 'k8s_audit', 'feature_flag'],
    });

    // R14: Reuse prior operator corrections if applicable
    const matchingCorrection = input.priorCorrections.find(
      (c) => c.serviceId === input.serviceId
    );
    if (correlated.attribution && matchingCorrection) {
      correlated.attribution.ruledOut.push(
        t('en', 'reasoning.rules.priorCorrection', {
          id: matchingCorrection.id,
          reason: matchingCorrection.reason,
        })
      );
    }

    const durationMs = Math.max(1, Date.now() - start);
    return {
      rawText: correlated.attribution
        ? JSON.stringify({
            object_kind: correlated.attribution.objectKind,
            object_name: correlated.attribution.objectName,
            field: correlated.attribution.field,
            evidence_ids: correlated.attribution.evidenceLinks.map((e) => e.id),
          })
        : JSON.stringify({
            status: 'insufficient_evidence',
            gaps: correlated.missingEvidenceGaps,
            evidence_ids: [],
          }),
      attribution: correlated.attribution ?? undefined,
      uncertaintyNote: correlated.hasSufficientEvidence
        ? undefined
        : t('en', 'reasoning.rules.insufficientEvidence', {
            gaps: correlated.missingEvidenceGaps.join('; '),
          }),
      tokensUsed: 0,
      durationMs,
      adapterUsed: this.adapterName,
    };
  }
}
