import { z } from "zod";

import { healthCheckInputSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

const healthCheckDataSchema = z.object({
  server: z.string(),
  version: z.string(),
  timestamp: z.string().optional(),
});

export const healthCheckTool = defineTool({
  name: "health_check",
  description: "Valida que el servidor MCP esta operativo.",
  security: {
    riskLevel: "low",
    capabilities: [],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: healthCheckInputSchema,
  outputSchema: createToolResultSchema(healthCheckDataSchema),
  async execute(input, dependencies) {
    dependencies.logger.debug("health_check executed");

    const data = {
      server: dependencies.config.serverName,
      version: dependencies.config.serverVersion,
      ...(input.includeTimestamp ? { timestamp: new Date().toISOString() } : {}),
    };

    return {
      structuredContent: createToolSuccessResult(data, {
        workspaceRoot: dependencies.config.workspaceRoot,
      }),
      text: [
        "mcp-dev-core is running",
        `server=${data.server}`,
        `version=${data.version}`,
        ...(data.timestamp ? [`timestamp=${data.timestamp}`] : []),
      ].join("\n"),
    };
  },
});
