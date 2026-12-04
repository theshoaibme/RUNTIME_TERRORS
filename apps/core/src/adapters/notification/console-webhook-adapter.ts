import type { Notification } from '../../domain/ports';
import type { Severity } from '../../domain/types/services';

export interface NotificationEntry {
  id: string;
  incidentId: string;
  severity: Severity;
  title: string;
  message: string;
  params?: Record<string, string | number>;
  timestamp: string;
  read: boolean;
}

export class ConsoleWebhookNotificationAdapter implements Notification {
  public readonly adapterName = 'console-webhook';
  public readonly sentEvents: Array<{
    incidentId: string;
    severity: Severity;
    title: string;
    message: string;
    timestamp: string;
  }> = [];

  private entries: NotificationEntry[] = [];
  private seq = 0;

  async notify(event: {
    incidentId: string;
    severity: Severity;
    title: string;
    message: string;
    params?: Record<string, string | number>;
    timestamp: string;
  }): Promise<void> {
    this.sentEvents.push(event);
    const entry: NotificationEntry = {
      id: `notif-${++this.seq}-${Date.now()}`,
      incidentId: event.incidentId,
      severity: event.severity,
      title: event.title,
      message: event.message,
      params: event.params,
      timestamp: event.timestamp,
      read: false,
    };
    this.entries.unshift(entry);
    if (this.entries.length > 100) {
      this.entries.length = 100;
    }
  }

  listNotifications(): NotificationEntry[] {
    return this.entries.map((e) => ({ ...e }));
  }

  getUnreadCount(): number {
    return this.entries.filter((e) => !e.read).length;
  }

  markRead(id: string): boolean {
    const found = this.entries.find((e) => e.id === id);
    if (!found) return false;
    found.read = true;
    return true;
  }

  markAllRead(): void {
    for (const e of this.entries) {
      e.read = true;
    }
  }
}
