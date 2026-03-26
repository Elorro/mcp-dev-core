import {
  listRecentAuditEventsDataSchema,
  listRecentAuditEventsInputSchema,
} from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const listRecentAuditEventsTool = defineTool({
  name: "list_recent_audit_events",
  description: "Lista eventos recientes de auditoria en memoria con filtros simples.",
  security: {
    riskLevel: "low",
    capabilities: ["audit_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: listRecentAuditEventsInputSchema,
  outputSchema: createToolResultSchema(listRecentAuditEventsDataSchema),
  async execute(input, dependencies) {
    const events = dependencies.auditBuffer.listEvents({
      ...(input.limit !== undefined ? { limit: input.limit } : {}),
      ...(input.toolName ? { toolName: input.toolName } : {}),
      ...(input.outcome ? { outcome: input.outcome } : {}),
    }).map((event) => ({
      startedAt: event.startedAt,
      toolName: event.toolName,
      outcome: event.outcome,
      executionMode: event.executionMode,
      durationMs: event.durationMs,
      securityDecision: {
        allowed: event.securityDecision.allowed,
        reasonCode: event.securityDecision.reasonCode,
        message: event.securityDecision.message,
      },
    }));

    return {
      structuredContent: createToolSuccessResult(
        {
          events,
        },
        {
          resultCount: events.length,
        },
      ),
      text: events.length
        ? events.map((event) => `${event.startedAt} ${event.toolName} ${event.outcome}`).join("\n")
        : "No audit events found.",
    };
  },
});
