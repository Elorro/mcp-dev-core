import { createSessionInputSchema, sessionDataSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const createSessionTool = defineTool({
  name: "create_session",
  description: "Crea una nueva sesion de trabajo en memoria y puede marcarla como activa.",
  security: {
    riskLevel: "medium",
    capabilities: ["context_write"],
    requiresApproval: false,
    allowedExecutionModes: ["normal", "trusted"],
  },
  inputSchema: createSessionInputSchema,
  outputSchema: createToolResultSchema(sessionDataSchema),
  async execute(input, dependencies) {
    const session = dependencies.sessionStore.createSession({
      title: input.title,
      workspaceRoot: dependencies.config.workspaceRoot,
      ...(input.goal ? { goal: input.goal } : {}),
      ...(input.tags ? { tags: input.tags } : {}),
      ...(input.metadata ? { metadata: input.metadata } : {}),
      ...(input.setActive !== undefined ? { setActive: input.setActive } : {}),
    });

    return {
      structuredContent: createToolSuccessResult(session, {
        workspaceRoot: dependencies.config.workspaceRoot,
        resultCount: 1,
      }),
      text: [
        `sessionId=${session.sessionId}`,
        `title=${session.title}`,
        `status=${session.status}`,
        `workspaceRoot=${session.workspaceRoot}`,
      ].join("\n"),
    };
  },
});
