import type { WorkerLogEntry } from '../domain/types/incident';

export type LogStreamCategory = 'service' | 'worker' | 'audit' | 'agent' | 'platform';

export interface UnifiedLogRecord {
  id: string;
  category: LogStreamCategory;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'BLOCKED';
  source: string;
  eventType: string;
  message: string;
  incidentId?: string;
  scenarioId?: string;
  traceId?: string;
  requestId?: string;
  responseFlags?: string;
  reporter?: string;
  details?: Record<string, unknown>;
}

export type StreamEvent =
  | { type: 'worker_log'; entry: WorkerLogEntry }
  | { type: 'unified_log'; entry: UnifiedLogRecord };

type StreamListener = (event: StreamEvent) => void;

export class LogStreamBus {
  private readonly listeners = new Set<StreamListener>();
  private readonly recentUnifiedLogs: UnifiedLogRecord[] = [];
  private readonly maxRecent = 200;

  subscribe(listener: StreamListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  listRecentUnifiedLogs(): UnifiedLogRecord[] {
    return [...this.recentUnifiedLogs];
  }

  publish(event: StreamEvent): void {
    if (event.type === 'unified_log') {
      this.recentUnifiedLogs.unshift(event.entry);
      if (this.recentUnifiedLogs.length > this.maxRecent) {
        this.recentUnifiedLogs.length = this.maxRecent;
      }
    }
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  publishWorkerLog(entry: WorkerLogEntry): void {
    this.publish({ type: 'worker_log', entry });
    this.publish({
      type: 'unified_log',
      entry: {
        id: entry.id,
        category: 'worker',
        timestamp: entry.timestamp,
        level: entry.level,
        source: entry.workerId,
        eventType: entry.eventType,
        message: entry.message,
        incidentId: entry.incidentId,
        details: {
          actionId: entry.actionId,
          outboxId: entry.outboxId,
          ...(entry.details ?? {}),
        },
      },
    });
  }
}
