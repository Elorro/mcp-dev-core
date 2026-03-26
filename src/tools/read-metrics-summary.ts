import {
  readMetricsSummaryDataSchema,
  readMetricsSummaryInputSchema,
} from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const readMetricsSummaryTool = defineTool({
  name: "read_metrics_summary",
  description: "Devuelve un resumen ligero de metricas operativas acumuladas del servidor.",
  security: {
    riskLevel: "low",
    capabilities: ["audit_read", "admin_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: readMetricsSummaryInputSchema,
  outputSchema: createToolResultSchema(readMetricsSummaryDataSchema),
  async execute(_input, dependencies) {
    const summary = dependencies.metricsStore.getSummary();

    return {
      structuredContent: createToolSuccessResult(
        {
          ...summary,
          uptimeSeconds: Math.floor(process.uptime()),
        },
        {
          resultCount: summary.toolMetrics.length,
        },
      ),
      text: [
        `totalInvocations=${summary.totalInvocations}`,
        `success=${summary.totalSuccesses}`,
        `error=${summary.totalErrors}`,
        `blocked=${summary.totalBlocked}`,
      ].join("\n"),
    };
  },
});
