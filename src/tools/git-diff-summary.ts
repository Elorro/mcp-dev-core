import { z } from "zod";

import { gitDiffSummaryDataSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

const gitDiffSummaryInputSchema = z.undefined();

export const gitDiffSummaryTool = defineTool({
  name: "git_diff_summary",
  description: "Resume cambios Git del workspace sin devolver diffs completos.",
  security: {
    riskLevel: "low",
    capabilities: ["git_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: gitDiffSummaryInputSchema,
  outputSchema: createToolResultSchema(gitDiffSummaryDataSchema),
  async execute(_input, dependencies) {
    const diffSummary = await dependencies.services.git.getDiffSummary();

    return {
      structuredContent: createToolSuccessResult(diffSummary, {
        workspaceRoot: dependencies.config.workspaceRoot,
        resultCount: diffSummary.changedFiles.length,
      }),
      text: diffSummary.summary,
    };
  },
});
