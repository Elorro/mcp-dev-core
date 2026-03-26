import {
  readSystemStatusDataSchema,
  readSystemStatusInputSchema,
} from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const readSystemStatusTool = defineTool({
  name: "read_system_status",
  description: "Devuelve una vista resumida del estado operativo actual del servidor MCP.",
  security: {
    riskLevel: "low",
    capabilities: ["context_read", "audit_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: readSystemStatusInputSchema,
  outputSchema: createToolResultSchema(readSystemStatusDataSchema),
  async execute(_input, dependencies) {
    const activeSession = dependencies.sessionStore.getActiveSession();
    const proposalCounts = dependencies.proposalStore.countByStatus();

    return {
      structuredContent: createToolSuccessResult(
        {
          executionMode: dependencies.config.executionMode,
          workspaceRoot: dependencies.config.workspaceRoot,
          persistenceEnabled: dependencies.config.persistenceEnabled,
          stateDir: dependencies.config.persistenceEnabled ? dependencies.config.stateDir : null,
          activeSessionId: activeSession?.sessionId ?? null,
          counts: {
            artifacts: dependencies.artifactStore.count(),
            sessions: dependencies.sessionStore.count(),
            proposals: proposalCounts,
            auditEvents: dependencies.auditBuffer.count(),
          },
          uptimeSeconds: Math.floor(process.uptime()),
        },
        {
          workspaceRoot: dependencies.config.workspaceRoot,
        },
      ),
      text: [
        `executionMode=${dependencies.config.executionMode}`,
        `persistenceEnabled=${String(dependencies.config.persistenceEnabled)}`,
        `activeSessionId=${activeSession?.sessionId ?? "none"}`,
        `artifacts=${dependencies.artifactStore.count()}`,
        `sessions=${dependencies.sessionStore.count()}`,
      ].join("\n"),
    };
  },
});
