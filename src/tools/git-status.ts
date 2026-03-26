import { z } from "zod";

import { gitStatusDataSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

const gitStatusInputSchema = z.undefined();

export const gitStatusTool = defineTool({
  name: "git_status",
  description: "Devuelve un resumen read-only del estado Git del workspace.",
  security: {
    riskLevel: "low",
    capabilities: ["git_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: gitStatusInputSchema,
  outputSchema: createToolResultSchema(gitStatusDataSchema),
  async execute(_input, dependencies) {
    const status = await dependencies.services.git.getStatusSummary();

    return {
      structuredContent: createToolSuccessResult(status, {
        workspaceRoot: dependencies.config.workspaceRoot,
        resultCount:
          status.stagedFiles.length + status.modifiedFiles.length + status.untrackedFiles.length,
      }),
      text: status.isGitRepository
        ? [
            `branch=${status.currentBranch ?? "detached"}`,
            `staged=${status.stagedFiles.length}`,
            `modified=${status.modifiedFiles.length}`,
            `untracked=${status.untrackedFiles.length}`,
          ].join("\n")
        : "Git repository not detected.",
    };
  },
});
