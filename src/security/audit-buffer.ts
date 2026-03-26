import type { ToolAuditEvent } from "./types.js";

export interface AuditEventFilter {
  toolName?: string;
  outcome?: ToolAuditEvent["outcome"];
  limit?: number;
}

export class InMemoryAuditBuffer {
  private readonly events: ToolAuditEvent[] = [];

  constructor(private readonly maxEvents = 200) {}

  addEvent(event: ToolAuditEvent): void {
    this.events.push({
      ...event,
      ...(event.metadata ? { metadata: { ...event.metadata } } : {}),
    });

    if (this.events.length > this.maxEvents) {
      this.events.splice(0, this.events.length - this.maxEvents);
    }
  }

  listEvents(filters: AuditEventFilter = {}): ToolAuditEvent[] {
    const limit = filters.limit ?? 20;

    return [...this.events]
      .filter((event) => (filters.toolName ? event.toolName === filters.toolName : true))
      .filter((event) => (filters.outcome ? event.outcome === filters.outcome : true))
      .slice(-limit)
      .reverse()
      .map((event) => ({
        ...event,
        ...(event.metadata ? { metadata: { ...event.metadata } } : {}),
      }));
  }

  count(): number {
    return this.events.length;
  }
}
