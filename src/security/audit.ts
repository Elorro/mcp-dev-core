import type { Logger } from "../server/logger.js";
import type { InMemoryAuditBuffer } from "./audit-buffer.js";
import type { ToolAuditEvent } from "./types.js";

export function auditToolInvocation(
  logger: Logger,
  event: ToolAuditEvent,
  auditBuffer?: InMemoryAuditBuffer,
): void {
  auditBuffer?.addEvent(event);

  const context = {
    toolName: event.toolName,
    startedAt: event.startedAt,
    finishedAt: event.finishedAt,
    durationMs: event.durationMs,
    executionMode: event.executionMode,
    securityDecision: event.securityDecision,
    outcome: event.outcome,
    ...(event.metadata ? { metadata: event.metadata } : {}),
  };

  if (event.outcome === "error") {
    logger.error("Tool invocation audited", context);
    return;
  }

  if (event.outcome === "blocked") {
    logger.warn("Tool invocation audited", context);
    return;
  }

  logger.info("Tool invocation audited", context);
}
