import {
  listRecentTracesDataSchema,
  listRecentTracesInputSchema,
} from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const listRecentTracesTool = defineTool({
  name: "list_recent_traces",
  description: "Lista trazas recientes de ejecucion con filtros simples y limite acotado.",
  security: {
    riskLevel: "low",
    capabilities: ["audit_read", "admin_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: listRecentTracesInputSchema,
  outputSchema: createToolResultSchema(listRecentTracesDataSchema),
  async execute(input, dependencies) {
    const traces = dependencies.traceStore.listTraces({
      ...(input.limit !== undefined ? { limit: input.limit } : {}),
      ...(input.toolName ? { toolName: input.toolName } : {}),
      ...(input.outcome ? { outcome: input.outcome } : {}),
    });

    return {
      structuredContent: createToolSuccessResult(
        {
          traces,
        },
        {
          resultCount: traces.length,
        },
      ),
      text: traces.length
        ? traces.map((trace) => `${trace.traceId} ${trace.toolName} ${trace.outcome}`).join("\n")
        : "No traces found.",
    };
  },
});
