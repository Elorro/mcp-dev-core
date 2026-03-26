import {
  commitMessagePreviewDataSchema,
  generateCommitMessagePreviewInputSchema,
} from "../schemas/tools.js";
import { GitOperationError } from "../utils/errors.js";
import { buildCommitMessagePreview } from "./commit-message.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

const generateCommitMessagePreviewOutputSchema = createToolResultSchema(commitMessagePreviewDataSchema);

export const generateCommitMessagePreviewTool = defineTool({
  name: "generate_commit_message_preview",
  description: "Genera una propuesta read-only de mensaje de commit usando staged changes y contexto actual.",
  security: {
    riskLevel: "low",
    capabilities: ["git_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: generateCommitMessagePreviewInputSchema,
  outputSchema: generateCommitMessagePreviewOutputSchema,
  async execute(_input, dependencies) {
    const status = await dependencies.services.git.getStatusSummary();

    if (!status.isGitRepository) {
      throw new GitOperationError("GIT_REPOSITORY_NOT_FOUND", "Git repository not detected.");
    }

    const diff = await dependencies.services.git.getDiffSummary();
    const activeSession = dependencies.sessionStore.getActiveSession();
    const preview = buildCommitMessagePreview(status, diff, activeSession?.title);

    return {
      structuredContent: createToolSuccessResult(
        {
          suggestedMessage: preview.suggestedMessage,
          rationale: preview.rationale,
          filesConsidered: preview.filesConsidered,
          branch: status.currentBranch,
          sessionId: activeSession?.sessionId ?? null,
        },
        {
          workspaceRoot: dependencies.config.workspaceRoot,
          resultCount: preview.filesConsidered.length,
        },
      ),
      text: [
        `branch=${status.currentBranch ?? "detached"}`,
        `sessionId=${activeSession?.sessionId ?? "none"}`,
        `suggestedMessage=${preview.suggestedMessage}`,
        preview.rationale,
      ].join("\n"),
    };
  },
});
