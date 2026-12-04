export function buildOpenApiSpec(serverUrl = '/api') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'CHA-BAGAN OPS AI — Kolapata Pay API',
      version: '1.0.0',
      description:
        'Public API reference for SLI/Error Budget evaluation, root-cause attribution, bounded AI agent control, transactional outbox workers, real-time SSE log streams, and system configuration.',
    },
    servers: [{ url: serverUrl, description: 'Active API Server' }],
    tags: [
      { name: 'Health', description: 'Liveness, readiness, and Prometheus metrics' },
      { name: 'SLO & Telemetry', description: 'Services, SLO rules, counters, exports, and observations' },
      { name: 'Incidents & Recovery', description: 'Incident lifecycle, attribution, plans, approvals, actions, verification, and PIR' },
      { name: 'Revisions & Scenarios', description: 'Git/GitOps change revisions, audit history, and scenario replay' },
      { name: 'Agent & Guardrails', description: 'Bounded agent execution, trajectory, autonomy, takeover, and kill switch' },
      { name: 'Workers & Outbox', description: 'Background worker status, manual poll tick, outbox retry, and worker SSE logs' },
      { name: 'Logs & Streams', description: 'Unified log explorer across service, worker, audit, agent, and platform alerts' },
      { name: 'Alerts & Config', description: '14B alerts, notifications, calibration, adapter switching, LLM & GitHub config' },
    ],
    paths: {
      '/healthz': {
        get: {
          tags: ['Health'],
          summary: 'Liveness probe',
          responses: { '200': { description: 'API process is alive' } },
        },
      },
      '/readyz': {
        get: {
          tags: ['Health'],
          summary: 'Readiness probe (checks SQLite / PostgreSQL store health)',
          responses: {
            '200': { description: 'Store and dependencies ready' },
            '503': { description: 'Store unavailable' },
          },
        },
      },
      '/metrics': {
        get: {
          tags: ['Health'],
          summary: 'Prometheus text metrics for platform self-telemetry',
          responses: { '200': { description: 'text/plain Prometheus exposition format' } },
        },
      },
      '/config/platform': {
        get: {
          tags: ['Alerts & Config'],
          summary: 'Get platform policy, roles, and guardrail configuration',
          responses: { '200': { description: 'Platform policy config' } },
        },
      },
      '/services': {
        get: {
          tags: ['SLO & Telemetry'],
          summary: 'List monitored services and SLO targets',
          responses: { '200': { description: 'Array of service definitions' } },
        },
      },
      '/slo': {
        get: {
          tags: ['SLO & Telemetry'],
          summary: 'Get active SLO objective, burn-rate thresholds, and exclusion rules',
          responses: { '200': { description: 'Current SLO configuration' } },
        },
      },
      '/slo/config': {
        patch: {
          tags: ['SLO & Telemetry'],
          summary: 'Update SLO objective or exclusion rules',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    objective: { type: 'number', example: 99.9 },
                    exclusions: { type: 'object' },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Updated SLO config' } },
        },
      },
      '/emulate': {
        post: {
          tags: ['Scenarios & Replay'],
          summary: 'Emulate a custom production incident without static fixtures',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['serviceId', 'errorRatePct', 'latencyP99Ms'],
                  properties: {
                    serviceId: { type: 'string', example: 'edge-gateway' },
                    errorRatePct: { type: 'number', example: 12 },
                    latencyP99Ms: { type: 'number', example: 850 },
                  },
                },
              },
            },
          },
          responses: { '201': { description: 'Emulated incident created and analyzed' } },
        },
      },
      '/slo/counters': {
        get: {
          tags: ['SLO & Telemetry'],
          summary: 'Compute live SLI counters, exclusions, and burn rate for a scenario',
          parameters: [
            { name: 'scenario', in: 'query', schema: { type: 'string', default: 'A' } },
          ],
          responses: { '200': { description: 'Computed SLI & exclusion counters' } },
        },
      },
      '/slo/export': {
        get: {
          tags: ['SLO & Telemetry'],
          summary: 'Export SLO rules as OpenSLO or Prometheus YAML',
          parameters: [
            { name: 'format', in: 'query', schema: { type: 'string', enum: ['openslo', 'prometheus'], default: 'openslo' } },
          ],
          responses: { '200': { description: 'YAML export payload' } },
        },
      },
      '/observations': {
        get: {
          tags: ['SLO & Telemetry'],
          summary: 'Get telemetry observations (requests, metrics, logs, spans) for a scenario',
          parameters: [
            { name: 'scenario', in: 'query', schema: { type: 'string', default: 'A' } },
          ],
          responses: { '200': { description: 'Telemetry bundle observations' } },
        },
      },
      '/incidents': {
        get: {
          tags: ['Incidents & Recovery'],
          summary: 'List incidents with optional severity, status, or service filters',
          parameters: [
            { name: 'severity', in: 'query', schema: { type: 'string' } },
            { name: 'status', in: 'query', schema: { type: 'string' } },
            { name: 'service', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Incident list' } },
        },
      },
      '/incidents/{id}': {
        get: {
          tags: ['Incidents & Recovery'],
          summary: 'Get full incident details, attribution, safety gates, plan, and verification',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Incident record' },
            '404': { description: 'Incident not found' },
          },
        },
        patch: {
          tags: ['Incidents & Recovery'],
          summary: 'Update incident metadata or status',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Updated incident' } },
        },
      },
      '/incidents/{id}/attribution': {
        post: {
          tags: ['Incidents & Recovery'],
          summary: 'Submit operator root-cause attribution correction',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Attribution updated' } },
        },
      },
      '/incidents/{id}/plans': {
        post: {
          tags: ['Incidents & Recovery'],
          summary: 'Generate or propose a recovery plan for an incident',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Recovery plan created' } },
        },
      },
      '/incidents/{id}/plans/{planId}': {
        patch: {
          tags: ['Incidents & Recovery'],
          summary: 'Edit a recovery plan action before approval',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'planId', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Plan updated' } },
        },
      },
      '/incidents/{id}/clarification': {
        post: {
          tags: ['Incidents & Recovery'],
          summary: 'Submit human clarification when attribution is ambiguous',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Clarification recorded' } },
        },
      },
      '/incidents/{id}/self-rollback': {
        post: {
          tags: ['Incidents & Recovery'],
          summary: 'Trigger operator self-rollback for an incident',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Self-rollback executed' } },
        },
      },
      '/incidents/{id}/approvals': {
        post: {
          tags: ['Incidents & Recovery'],
          summary: 'Approve a pending recovery action',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Action approved' },
            '409': { description: 'State or safety gate conflict' },
          },
        },
      },
      '/incidents/{id}/actions': {
        post: {
          tags: ['Incidents & Recovery'],
          summary: 'Execute or enqueue a remediation action (idempotent via Idempotency-Key)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Action executed or queued' },
            '409': { description: 'Safety guard or approval conflict' },
          },
        },
      },
      '/incidents/{id}/verification': {
        post: {
          tags: ['Incidents & Recovery'],
          summary: 'Verify post-remediation recovery SLOs',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Verification recorded' } },
        },
      },
      '/incidents/{id}/closure': {
        post: {
          tags: ['Incidents & Recovery'],
          summary: 'Close a verified incident',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Incident resolved and closed' } },
        },
      },
      '/incidents/{id}/reopen': {
        post: {
          tags: ['Incidents & Recovery'],
          summary: 'Reopen a resolved incident',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Incident reopened' } },
        },
      },
      '/incidents/{id}/pir': {
        get: {
          tags: ['Incidents & Recovery'],
          summary: 'Get Post-Incident Review (PIR) report',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'PIR report' } },
        },
        post: {
          tags: ['Incidents & Recovery'],
          summary: 'Generate Post-Incident Review (PIR) report',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Generated PIR report' } },
        },
      },
      '/revisions': {
        get: {
          tags: ['Revisions & Scenarios'],
          summary: 'List Git, GitOps, Kubernetes audit, and feature-flag change revisions',
          parameters: [{ name: 'scenario', in: 'query', schema: { type: 'string', default: 'A' } }],
          responses: { '200': { description: 'Change revision list' } },
        },
      },
      '/history/{entity_id}': {
        get: {
          tags: ['Revisions & Scenarios'],
          summary: 'Get immutable audit history events for an incident or entity',
          parameters: [{ name: 'entity_id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Audit history events' } },
        },
      },
      '/scenarios': {
        get: {
          tags: ['Revisions & Scenarios'],
          summary: 'List all 18 scenarios (A–R) with localized metadata',
          responses: { '200': { description: 'Scenario catalog' } },
        },
      },
      '/scenarios/{id}/replay': {
        post: {
          tags: ['Revisions & Scenarios'],
          summary: 'Replay a scenario and run detection + attribution',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Replayed incident state' } },
        },
      },
      '/incidents/{id}/agent/run': {
        post: {
          tags: ['Agent & Guardrails'],
          summary: 'Run bounded AI agent tools with 5-layer safety guardrails',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Agent trajectory result' } },
        },
      },
      '/incidents/{id}/agent/trajectory': {
        get: {
          tags: ['Agent & Guardrails'],
          summary: 'Get recorded agent trajectory steps and guardrail verdicts',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Trajectory steps' } },
        },
      },
      '/incidents/{id}/agent/autonomy': {
        post: {
          tags: ['Agent & Guardrails'],
          summary: 'Change autonomy level (L0–L3) for an incident',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Updated autonomy level' } },
        },
      },
      '/incidents/{id}/agent/takeover': {
        post: {
          tags: ['Agent & Guardrails'],
          summary: 'Human operator takeover of agent execution',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Takeover recorded' } },
        },
      },
      '/agent/kill-switch': {
        get: {
          tags: ['Agent & Guardrails'],
          summary: 'Get global AI kill-switch state',
          responses: { '200': { description: 'Kill switch active flag' } },
        },
        post: {
          tags: ['Agent & Guardrails'],
          summary: 'Activate or deactivate global AI kill-switch',
          responses: { '200': { description: 'Updated kill switch state' } },
        },
      },
      '/workers/status': {
        get: {
          tags: ['Workers & Outbox'],
          summary: 'Get background worker health, heartbeat age, outbox counts, and recent logs',
          responses: { '200': { description: 'Worker status snapshot' } },
        },
      },
      '/workers/tick': {
        post: {
          tags: ['Workers & Outbox'],
          summary: 'Trigger one worker outbox poll cycle on demand',
          responses: { '200': { description: 'Poll cycle result' } },
        },
      },
      '/workers/outbox/{id}/retry': {
        post: {
          tags: ['Workers & Outbox'],
          summary: 'Re-queue a failed outbox item for retry',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Outbox item re-queued' },
            '404': { description: 'Outbox entry not found' },
          },
        },
      },
      '/workers/logs': {
        get: {
          tags: ['Workers & Outbox'],
          summary: 'Query persisted worker execution logs',
          parameters: [
            { name: 'level', in: 'query', schema: { type: 'string', enum: ['ALL', 'INFO', 'WARN', 'ERROR'] } },
            { name: 'eventType', in: 'query', schema: { type: 'string' } },
            { name: 'incidentId', in: 'query', schema: { type: 'string' } },
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 200 } },
          ],
          responses: { '200': { description: 'Filtered worker logs' } },
        },
      },
      '/workers/logs/stream': {
        get: {
          tags: ['Workers & Outbox'],
          summary: 'Server-Sent Events (SSE) stream of real-time worker logs',
          responses: { '200': { description: 'text/event-stream SSE feed' } },
        },
      },
      '/logs': {
        get: {
          tags: ['Logs & Streams'],
          summary: 'Unified log explorer across service OTel, worker, audit, agent, and platform logs',
          parameters: [
            { name: 'type', in: 'query', schema: { type: 'string', enum: ['all', 'service', 'worker', 'audit', 'agent', 'platform'] } },
            { name: 'level', in: 'query', schema: { type: 'string', enum: ['ALL', 'INFO', 'WARN', 'ERROR', 'BLOCKED'] } },
            { name: 'service', in: 'query', schema: { type: 'string' } },
            { name: 'scenario', in: 'query', schema: { type: 'string' } },
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 250 } },
          ],
          responses: { '200': { description: 'Unified log records' } },
        },
      },
      '/logs/stream': {
        get: {
          tags: ['Logs & Streams'],
          summary: 'Server-Sent Events (SSE) stream of unified real-time logs',
          responses: { '200': { description: 'text/event-stream SSE feed' } },
        },
      },
      '/alerts': {
        get: {
          tags: ['Alerts & Config'],
          summary: 'Get 14B platform health alerts and self-telemetry metrics',
          responses: { '200': { description: 'Alerts and platform health' } },
        },
      },
      '/notifications': {
        get: {
          tags: ['Alerts & Config'],
          summary: 'List operator notifications and unread count',
          responses: { '200': { description: 'Notification feed' } },
        },
      },
      '/notifications/{id}/read': {
        post: {
          tags: ['Alerts & Config'],
          summary: 'Mark a notification as read',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Updated unread count' } },
        },
      },
      '/notifications/read-all': {
        post: {
          tags: ['Alerts & Config'],
          summary: 'Mark all notifications as read',
          responses: { '200': { description: 'All notifications marked read' } },
        },
      },
      '/calibration': {
        get: {
          tags: ['Alerts & Config'],
          summary: 'Get attribution calibration metrics and operator corrections',
          responses: { '200': { description: 'Calibration summary and records' } },
        },
      },
      '/adapter-switch': {
        get: {
          tags: ['Alerts & Config'],
          summary: 'Get active metrics, remediation, and reasoning adapters',
          responses: { '200': { description: 'Active adapters' } },
        },
        post: {
          tags: ['Alerts & Config'],
          summary: 'Switch active adapters at runtime',
          responses: { '200': { description: 'Updated adapters' } },
        },
      },
      '/config/llm': {
        get: {
          tags: ['Alerts & Config'],
          summary: 'Get masked LLM reasoning configuration',
          responses: { '200': { description: 'Masked LLM config' } },
        },
        post: {
          tags: ['Alerts & Config'],
          summary: 'Update and persist encrypted LLM configuration',
          responses: { '200': { description: 'Updated LLM config' } },
        },
      },
      '/config/llm/test': {
        post: {
          tags: ['Alerts & Config'],
          summary: 'Test LLM endpoint connectivity and latency',
          responses: { '200': { description: 'Connection test result' } },
        },
      },
      '/config/github': {
        get: {
          tags: ['Alerts & Config'],
          summary: 'Get masked Git/PR remediation provider configuration',
          responses: { '200': { description: 'Masked Git config' } },
        },
        post: {
          tags: ['Alerts & Config'],
          summary: 'Update and persist encrypted Git/PR provider configuration',
          responses: { '200': { description: 'Updated Git config' } },
        },
      },
      '/admin/reset': {
        post: {
          tags: ['Alerts & Config'],
          summary: 'Reset demo store (preserves encrypted LLM & GitHub configs)',
          responses: { '200': { description: 'Store reset confirmation' } },
        },
      },
    },
  };
}
