import { setActiveSessionInputSchema, sessionDataSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const setActiveSessionTool = defineTool({
  name: "set_active_session",
  description: "Marca una sesion como activa. Solo puede haber una sesion activa por proceso.",
  security: {
    riskLevel: "medium",
    capabilities: ["context_write"],
    requiresApproval: false,
    allowedExecutionModes: ["normal", "trusted"],
  },
  inputSchema: setActiveSessionInputSchema,
  outputSchema: createToolResultSchema(sessionDataSchema),
  async execute(input, dependencies) {
    const session = dependencies.sessionStore.setActiveSession(input.sessionId);

    return {
      structuredContent: createToolSuccessResult(session, {
        workspaceRoot: dependencies.config.workspaceRoot,
        resultCount: 1,
      }),
      text: [
        `sessionId=${session.sessionId}`,
        `title=${session.title}`,
        `status=${session.status}`,
      ].join("\n"),
    };
  },
});
