import {
  saveArtifactDataSchema,
  saveArtifactInputSchema,
} from "../schemas/tools.js";
import { SessionError } from "../utils/errors.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const saveArtifactTool = defineTool({
  name: "save_artifact",
  description: "Guarda o actualiza un artifact estructurado explícito en el store local en memoria.",
  security: {
    riskLevel: "medium",
    capabilities: ["context_write"],
    requiresApproval: false,
    allowedExecutionModes: ["normal", "trusted"],
  },
  inputSchema: saveArtifactInputSchema,
  outputSchema: createToolResultSchema(saveArtifactDataSchema),
  async execute(input, dependencies) {
    if (input.sessionId && !dependencies.sessionStore.getSession(input.sessionId)) {
      throw new SessionError("SESSION_NOT_FOUND", "Session does not exist.", {
        sessionId: input.sessionId,
      });
    }

    const existing = input.artifactId
      ? dependencies.artifactStore.getArtifact(input.artifactId)
      : undefined;
    const artifact = dependencies.artifactStore.saveArtifact({
      kind: input.kind,
      title: input.title,
      content: input.content,
      ...(input.artifactId ? { artifactId: input.artifactId } : {}),
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      ...(input.tags ? { tags: input.tags } : {}),
      ...(input.sourceTool ? { sourceTool: input.sourceTool } : {}),
      ...(input.metadata ? { metadata: input.metadata } : {}),
    });
    const action = existing ? ("updated" as const) : ("created" as const);

    return {
      structuredContent: createToolSuccessResult(
        {
          artifact,
          action,
        },
        {
          resultCount: 1,
        },
      ),
      text: [
        `artifactId=${artifact.artifactId}`,
        `action=${action}`,
        `kind=${artifact.kind}`,
        `title=${artifact.title}`,
        `updatedAt=${artifact.updatedAt}`,
      ].join("\n"),
    };
  },
});
