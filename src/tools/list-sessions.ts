import { listSessionsDataSchema, listSessionsInputSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const listSessionsTool = defineTool({
  name: "list_sessions",
  description: "Lista sesiones de trabajo en memoria con filtros simples por estado o tag.",
  security: {
    riskLevel: "low",
    capabilities: ["context_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: listSessionsInputSchema,
  outputSchema: createToolResultSchema(listSessionsDataSchema),
  async execute(input, dependencies) {
    const sessions = dependencies.sessionStore.listSessions({
      ...(input.status ? { status: input.status } : {}),
      ...(input.tag ? { tag: input.tag } : {}),
      ...(input.limit !== undefined ? { limit: input.limit } : {}),
    });
    const activeSession = dependencies.sessionStore.getActiveSession();

    return {
      structuredContent: createToolSuccessResult(
        {
          sessions,
          activeSessionId: activeSession?.sessionId ?? null,
        },
        {
          workspaceRoot: dependencies.config.workspaceRoot,
          resultCount: sessions.length,
        },
      ),
      text: sessions.length
        ? sessions.map((session) => `${session.sessionId} ${session.status} ${session.title}`).join("\n")
        : "No sessions found.",
    };
  },
});
