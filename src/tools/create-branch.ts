import { createBranchDataSchema, createBranchInputSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const createBranchTool = defineTool({
  name: "create_branch",
  description: "Crea una rama Git local de forma segura y opcionalmente hace checkout inmediato.",
  security: {
    riskLevel: "medium",
    capabilities: ["git_write"],
    requiresApproval: false,
    allowedExecutionModes: ["normal", "trusted"],
  },
  inputSchema: createBranchInputSchema,
  outputSchema: createToolResultSchema(createBranchDataSchema),
  async execute(input, dependencies) {
    const result = await dependencies.services.git.createBranch(input.branchName, input.checkout);

    return {
      structuredContent: createToolSuccessResult(result, {
        workspaceRoot: dependencies.config.workspaceRoot,
        resultCount: 1,
      }),
      text: [
        `branchName=${result.branchName}`,
        `currentBranch=${result.currentBranch ?? "detached"}`,
        `checkedOut=${String(result.checkedOut)}`,
      ].join("\n"),
    };
  },
});
