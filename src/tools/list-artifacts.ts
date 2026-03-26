import { listArtifactsDataSchema, listArtifactsInputSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const listArtifactsTool = defineTool({
  name: "list_artifacts",
  description: "Lista artifacts guardados durante la sesión con filtros simples por tipo o tag.",
  security: {
    riskLevel: "low",
    capabilities: ["context_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: listArtifactsInputSchema,
  outputSchema: createToolResultSchema(listArtifactsDataSchema),
  async execute(input, dependencies) {
    const artifacts = dependencies.artifactStore.listArtifacts({
      ...(input.kind ? { kind: input.kind } : {}),
      ...(input.tag ? { tag: input.tag } : {}),
      ...(input.limit !== undefined ? { limit: input.limit } : {}),
    }).map((artifact) => ({
      artifactId: artifact.artifactId,
      kind: artifact.kind,
      title: artifact.title,
      createdAt: artifact.createdAt,
      updatedAt: artifact.updatedAt,
      ...(artifact.tags ? { tags: artifact.tags } : {}),
      ...(artifact.sourceTool ? { sourceTool: artifact.sourceTool } : {}),
    }));

    return {
      structuredContent: createToolSuccessResult(
        {
          artifacts,
        },
        {
          resultCount: artifacts.length,
        },
      ),
      text: artifacts.length
        ? artifacts
            .map((artifact) => `${artifact.artifactId} ${artifact.kind} ${artifact.title}`)
            .join("\n")
        : "No artifacts found.",
    };
  },
});
