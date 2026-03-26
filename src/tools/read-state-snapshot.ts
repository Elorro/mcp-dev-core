import {
  readStateSnapshotDataSchema,
  readStateSnapshotInputSchema,
} from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const readStateSnapshotTool = defineTool({
  name: "read_state_snapshot",
  description: "Devuelve un snapshot resumido del estado operativo actual sin exponer dumps completos.",
  security: {
    riskLevel: "low",
    capabilities: ["context_read", "audit_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: readStateSnapshotInputSchema,
  outputSchema: createToolResultSchema(readStateSnapshotDataSchema),
  async execute(_input, dependencies) {
    const activeSession = dependencies.sessionStore.getActiveSession();
    const proposalCounts = dependencies.proposalStore.countByStatus();

    return {
      structuredContent: createToolSuccessResult(
        {
          activeSession,
          artifactCount: dependencies.artifactStore.count(),
          sessionCount: dependencies.sessionStore.count(),
          proposalCounts,
          persistence: {
            enabled: dependencies.config.persistenceEnabled,
            stateDir: dependencies.config.persistenceEnabled ? dependencies.config.stateDir : null,
          },
        },
        {
          workspaceRoot: dependencies.config.workspaceRoot,
        },
      ),
      text: [
        `activeSession=${activeSession?.sessionId ?? "none"}`,
        `artifactCount=${dependencies.artifactStore.count()}`,
        `sessionCount=${dependencies.sessionStore.count()}`,
        `pendingProposals=${proposalCounts.pending}`,
      ].join("\n"),
    };
  },
});
