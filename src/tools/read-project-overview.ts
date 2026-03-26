import { readProjectOverviewInputSchema, projectOverviewDataSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const readProjectOverviewTool = defineTool({
  name: "read_project_overview",
  description: "Inspecciona el workspace y devuelve un resumen practico del proyecto.",
  security: {
    riskLevel: "low",
    capabilities: ["read_files"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: readProjectOverviewInputSchema,
  outputSchema: createToolResultSchema(projectOverviewDataSchema),
  async execute(_input, dependencies) {
    const overview = await dependencies.services.project.inspect(
      dependencies.config.overviewMaxEntries,
    );

    return {
      structuredContent: createToolSuccessResult(
        overview,
        {
          workspaceRoot: dependencies.config.workspaceRoot,
          resultCount: overview.topLevelEntries.length,
        },
      ),
      text: [
        "Project overview",
        ...overview.summary,
        "",
        "Top-level entries:",
        ...overview.topLevelEntries,
      ].join("\n"),
    };
  },
});
