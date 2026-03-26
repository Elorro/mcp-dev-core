import type { ToolAuditEvent } from "../security/types.js";

export interface ToolMetricsSnapshot {
  toolName: string;
  totalInvocations: number;
  successCount: number;
  errorCount: number;
  blockedCount: number;
  totalDurationMs: number;
  averageDurationMs: number;
  lastInvokedAt: string | null;
}

export interface MetricsSummary {
  totalInvocations: number;
  totalSuccesses: number;
  totalErrors: number;
  totalBlocked: number;
  toolMetrics: ToolMetricsSnapshot[];
  topTools: Array<{
    toolName: string;
    totalInvocations: number;
  }>;
}

interface MutableToolMetrics {
  toolName: string;
  totalInvocations: number;
  successCount: number;
  errorCount: number;
  blockedCount: number;
  totalDurationMs: number;
  lastInvokedAt: string | null;
}

export class InMemoryMetricsStore {
  private totalInvocations = 0;
  private totalSuccesses = 0;
  private totalErrors = 0;
  private totalBlocked = 0;
  private readonly toolMetrics = new Map<string, MutableToolMetrics>();

  record(event: ToolAuditEvent): void {
    this.totalInvocations += 1;

    if (event.outcome === "success") {
      this.totalSuccesses += 1;
    } else if (event.outcome === "error") {
      this.totalErrors += 1;
    } else {
      this.totalBlocked += 1;
    }

    const metrics = this.toolMetrics.get(event.toolName) ?? {
      toolName: event.toolName,
      totalInvocations: 0,
      successCount: 0,
      errorCount: 0,
      blockedCount: 0,
      totalDurationMs: 0,
      lastInvokedAt: null,
    };

    metrics.totalInvocations += 1;
    metrics.totalDurationMs += event.durationMs;
    metrics.lastInvokedAt = event.finishedAt;

    if (event.outcome === "success") {
      metrics.successCount += 1;
    } else if (event.outcome === "error") {
      metrics.errorCount += 1;
    } else {
      metrics.blockedCount += 1;
    }

    this.toolMetrics.set(event.toolName, metrics);
  }

  getSummary(): MetricsSummary {
    const toolMetrics = [...this.toolMetrics.values()]
      .map((metrics) => this.toSnapshot(metrics))
      .sort((left, right) => right.totalInvocations - left.totalInvocations || left.toolName.localeCompare(right.toolName));

    return {
      totalInvocations: this.totalInvocations,
      totalSuccesses: this.totalSuccesses,
      totalErrors: this.totalErrors,
      totalBlocked: this.totalBlocked,
      toolMetrics,
      topTools: toolMetrics.slice(0, 5).map((metrics) => ({
        toolName: metrics.toolName,
        totalInvocations: metrics.totalInvocations,
      })),
    };
  }

  getToolMetrics(toolName: string): ToolMetricsSnapshot | null {
    const metrics = this.toolMetrics.get(toolName);
    return metrics ? this.toSnapshot(metrics) : null;
  }

  private toSnapshot(metrics: MutableToolMetrics): ToolMetricsSnapshot {
    return {
      ...metrics,
      averageDurationMs:
        metrics.totalInvocations === 0 ? 0 : metrics.totalDurationMs / metrics.totalInvocations,
    };
  }
}
