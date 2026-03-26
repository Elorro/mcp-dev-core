import { readSessionInputSchema, sessionDataSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";
import { SessionError } from "../utils/errors.js";

export const readSessionTool = defineTool({
  name: "read_session",
  description: "Lee una sesion completa desde el store local en memoria usando su sessionId.",
  security: {
    riskLevel: "low",
    capabilities: ["context_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: readSessionInputSchema,
  outputSchema: createToolResultSchema(sessionDataSchema),
  async execute(input, dependencies) {
    const session = dependencies.sessionStore.getSession(input.sessionId);

    if (!session) {
      throw new SessionError("SESSION_NOT_FOUND", "Session does not exist.", {
        sessionId: input.sessionId,
      });
    }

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
