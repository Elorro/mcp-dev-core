import { randomUUID } from "node:crypto";

import type { ExecutionMode } from "../types/common.js";

export interface TraceSecurityDecision {
  allowed: boolean;
  reasonCode: "allowed" | "execution_mode_blocked" | "approval_required";
  message: string;
}

export interface ToolTraceRecord {
  traceId: string;
  toolName: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  outcome: "success" | "error" | "blocked";
  executionMode: ExecutionMode;
  securityDecision: TraceSecurityDecision;
  sessionId?: string;
  proposalId?: string;
}

export interface TraceFilter {
  limit?: number;
  toolName?: string;
  outcome?: ToolTraceRecord["outcome"];
}

export class InMemoryTraceStore {
  private readonly traces: ToolTraceRecord[] = [];

  constructor(private readonly maxTraces = 200) {}

  addTrace(trace: Omit<ToolTraceRecord, "traceId">): ToolTraceRecord {
    const record: ToolTraceRecord = {
      traceId: randomUUID(),
      ...trace,
    };

    this.traces.push(record);

    if (this.traces.length > this.maxTraces) {
      this.traces.splice(0, this.traces.length - this.maxTraces);
    }

    return { ...record };
  }

  listTraces(filters: TraceFilter = {}): ToolTraceRecord[] {
    const limit = filters.limit ?? 20;

    return [...this.traces]
      .filter((trace) => (filters.toolName ? trace.toolName === filters.toolName : true))
      .filter((trace) => (filters.outcome ? trace.outcome === filters.outcome : true))
      .slice(-limit)
      .reverse()
      .map((trace) => ({ ...trace }));
  }

  count(): number {
    return this.traces.length;
  }
}
