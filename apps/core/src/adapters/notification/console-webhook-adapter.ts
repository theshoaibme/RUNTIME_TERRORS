import type { Notification } from '../../domain/ports';
import type { Severity } from '../../domain/types/services';

export class ConsoleWebhookNotificationAdapter implements Notification {
  public readonly adapterName = 'console-webhook';
  public readonly sentEvents: Array<{
    incidentId: string;
    severity: Severity;
    title: string;
    message: string;
    timestamp: string;
  }> = [];

  async notify(event: {
    incidentId: string;
    severity: Severity;
    title: string;
    message: string;
    timestamp: string;
  }): Promise<void> {
    this.sentEvents.push(event);
  }
}
