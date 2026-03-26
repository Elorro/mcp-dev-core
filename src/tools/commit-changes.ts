import {
  commitChangesDataSchema,
  commitChangesInputSchema,
} from "../schemas/tools.js";
import type { ToolSecurityPolicy } from "../security/types.js";
import type { ProposalStatus } from "../security/proposal-store.js";
import { GitOperationError, ProposalError, SessionError, ToolExecutionError } from "../utils/errors.js";
import { createCommitChangesPayload } from "./patch-payload.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

const commitChangesApplySecurity: ToolSecurityPolicy = {
  riskLevel: "high",
  capabilities: ["git_write"],
  requiresApproval: true,
  allowedExecutionModes: ["trusted"],
};

const commitChangesPreviewSecurity: ToolSecurityPolicy = {
  riskLevel: "medium",
  capabilities: ["git_write"],
  requiresApproval: false,
  allowedExecutionModes: ["normal", "trusted"],
};

const commitChangesApprovedApplySecurity: ToolSecurityPolicy = {
  riskLevel: "high",
  capabilities: ["git_write"],
  requiresApproval: false,
  allowedExecutionModes: ["trusted"],
};

export const commitChangesTool = defineTool({
  name: "commit_changes",
  description: "Propone y crea un commit Git usando solo cambios staged y una proposal aprobada.",
  security: commitChangesApplySecurity,
  resolveSecurityPolicy(input, dependencies) {
    if (input.dryRun) {
      return commitChangesPreviewSecurity;
    }

    if (!input.proposalId) {
      return commitChangesApplySecurity;
    }

    const proposal = dependencies.proposalStore.getProposal(input.proposalId);

    if (proposal?.status === "approved") {
      return commitChangesApprovedApplySecurity;
    }

    return commitChangesApplySecurity;
  },
  inputSchema: commitChangesInputSchema,
  outputSchema: createToolResultSchema(commitChangesDataSchema),
  async execute(input, dependencies) {
    const associatedSession = input.sessionId
      ? dependencies.sessionStore.getSession(input.sessionId)
      : dependencies.sessionStore.getActiveSession();

    if (input.sessionId && !associatedSession) {
      throw new SessionError("SESSION_NOT_FOUND", "Session does not exist.", {
        sessionId: input.sessionId,
      });
    }

    const status = await dependencies.services.git.getStatusSummary();

    if (!status.isGitRepository) {
      throw new GitOperationError("GIT_REPOSITORY_NOT_FOUND", "Git repository not detected.");
    }

    if (status.stagedFiles.length === 0 && !input.allowEmpty) {
      throw new GitOperationError(
        "GIT_NO_STAGED_CHANGES",
        "No staged changes are available to commit.",
      );
    }

    const payload = createCommitChangesPayload({
      commitMessage: input.commitMessage,
      allowEmpty: input.allowEmpty,
    });

    if (input.dryRun) {
      const proposal = dependencies.proposalStore.createProposal({
        toolName: "commit_changes",
        ttlMs: dependencies.config.proposalTtlMs,
        ...(associatedSession ? { sessionId: associatedSession.sessionId } : {}),
        payload,
        metadata: {
          branch: status.currentBranch,
          stagedFiles: status.stagedFiles,
        },
      });

      return {
        structuredContent: createToolSuccessResult(
          {
            proposalId: proposal.proposalId,
            proposalStatus: proposal.status as ProposalStatus,
            expiresAt: proposal.expiresAt,
            sessionId: proposal.sessionId ?? null,
            branch: status.currentBranch,
            commitMessage: input.commitMessage,
            stagedFiles: status.stagedFiles,
            commitSha: null,
            summary: `Prepared commit proposal for ${status.stagedFiles.length} staged files.`,
            applied: false,
            dryRun: true,
          },
          {
            workspaceRoot: dependencies.config.workspaceRoot,
            resultCount: status.stagedFiles.length,
          },
        ),
        text: [
          `proposalId=${proposal.proposalId}`,
          `proposalStatus=${proposal.status}`,
          `branch=${status.currentBranch ?? "detached"}`,
          `stagedFiles=${status.stagedFiles.length}`,
          `commitMessage=${input.commitMessage}`,
        ].join("\n"),
      };
    }

    if (!input.proposalId) {
      throw new ProposalError(
        "PROPOSAL_ID_REQUIRED",
        "proposalId is required to apply commit_changes.",
      );
    }

    const proposal = dependencies.proposalStore.getProposal<ReturnType<typeof createCommitChangesPayload>>(input.proposalId);

    if (!proposal) {
      throw new ProposalError("PROPOSAL_NOT_FOUND", "Proposal does not exist.", {
        proposalId: input.proposalId,
      });
    }

    if (proposal.toolName !== "commit_changes") {
      throw new ProposalError("PROPOSAL_MISMATCH", "Proposal does not belong to commit_changes.", {
        proposalId: input.proposalId,
        toolName: proposal.toolName,
      });
    }

    if (proposal.status === "pending") {
      throw new ProposalError("PROPOSAL_NOT_APPROVED", "Proposal is still pending approval.", {
        proposalId: input.proposalId,
      });
    }

    if (proposal.status === "expired") {
      throw new ProposalError("PROPOSAL_EXPIRED", "Proposal has expired.", {
        proposalId: input.proposalId,
      });
    }

    if (proposal.status === "applied") {
      throw new ProposalError("PROPOSAL_ALREADY_APPLIED", "Proposal has already been applied.", {
        proposalId: input.proposalId,
      });
    }

    if (proposal.status !== "approved") {
      throw new ToolExecutionError("Proposal is not in an applicable state.", {
        proposalId: input.proposalId,
        status: proposal.status,
      });
    }

    if (proposal.payload.operationHash !== payload.operationHash) {
      throw new ProposalError(
        "PROPOSAL_MISMATCH",
        "The requested commit does not match the approved proposal.",
        {
          proposalId: input.proposalId,
        },
      );
    }

    const commit = await dependencies.services.git.createCommit(input.commitMessage, input.allowEmpty);
    dependencies.proposalStore.markApplied(input.proposalId);

    return {
      structuredContent: createToolSuccessResult(
        {
          proposalId: input.proposalId,
          proposalStatus: "applied" as ProposalStatus,
          expiresAt: proposal.expiresAt,
          sessionId: proposal.sessionId ?? null,
          branch: commit.branch,
          commitMessage: input.commitMessage,
          stagedFiles: status.stagedFiles,
          commitSha: commit.commitSha,
          summary: commit.summary,
          applied: true,
          dryRun: false,
        },
        {
          workspaceRoot: dependencies.config.workspaceRoot,
          resultCount: status.stagedFiles.length,
        },
      ),
      text: [
        `proposalId=${input.proposalId}`,
        `commitSha=${commit.commitSha}`,
        `branch=${commit.branch ?? "detached"}`,
        commit.summary,
      ].join("\n"),
    };
  },
});
