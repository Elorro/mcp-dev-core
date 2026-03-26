import { artifactDataSchema, readArtifactInputSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";
import { ArtifactError } from "../utils/errors.js";

export const readArtifactTool = defineTool({
  name: "read_artifact",
  description: "Lee un artifact completo desde el store local en memoria usando su artifactId.",
  security: {
    riskLevel: "low",
    capabilities: ["context_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: readArtifactInputSchema,
  outputSchema: createToolResultSchema(artifactDataSchema),
  async execute(input, dependencies) {
    const artifact = dependencies.artifactStore.getArtifact(input.artifactId);

    if (!artifact) {
      throw new ArtifactError("ARTIFACT_NOT_FOUND", "Artifact does not exist.", {
        artifactId: input.artifactId,
      });
    }

    return {
      structuredContent: createToolSuccessResult(artifact, {
        resultCount: 1,
      }),
      text: [
        `artifactId=${artifact.artifactId}`,
        `kind=${artifact.kind}`,
        `title=${artifact.title}`,
        `updatedAt=${artifact.updatedAt}`,
        "",
        artifact.content,
      ].join("\n"),
    };
  },
});
