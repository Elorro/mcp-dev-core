import { ProposalError, SessionError, ToolExecutionError } from "../utils/errors.js";
import {
  writeFilePatchDataSchema,
  writeFilePatchInputSchema,
} from "../schemas/tools.js";
import type { ToolSecurityPolicy } from "../security/types.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";
import {
  createWriteFilePatchPayload,
  type WriteFilePatchProposalPayload,
} from "./patch-payload.js";
import type { ProposalStatus } from "../security/proposal-store.js";

const writeFilePatchApplySecurity: ToolSecurityPolicy = {
  riskLevel: "high",
  capabilities: ["write_files"],
  requiresApproval: true,
  allowedExecutionModes: ["trusted"],
};

const writeFilePatchPreviewSecurity: ToolSecurityPolicy = {
  riskLevel: "medium",
  capabilities: ["write_files"],
  requiresApproval: false,
  allowedExecutionModes: ["safe", "normal", "trusted"],
};

const writeFilePatchApprovedApplySecurity: ToolSecurityPolicy = {
  riskLevel: "high",
  capabilities: ["write_files"],
  requiresApproval: false,
  allowedExecutionModes: ["trusted"],
};

export const writeFilePatchTool = defineTool({
  name: "write_file_patch",
  description: "Propone y aplica un patch de texto controlado dentro del workspace cuando existe una proposal aprobada.",
  security: writeFilePatchApplySecurity,
  resolveSecurityPolicy(input, dependencies) {
    if (input.dryRun) {
      return writeFilePatchPreviewSecurity;
    }

    if (!input.proposalId) {
      return writeFilePatchApplySecurity;
    }

    const proposal = dependencies.proposalStore.getProposal<WriteFilePatchProposalPayload>(input.proposalId);

    if (proposal?.status === "approved") {
      return writeFilePatchApprovedApplySecurity;
    }

    return writeFilePatchApplySecurity;
  },
  inputSchema: writeFilePatchInputSchema,
  outputSchema: createToolResultSchema(writeFilePatchDataSchema),
  async execute(input, dependencies) {
    const associatedSession = input.sessionId
      ? dependencies.sessionStore.getSession(input.sessionId)
      : dependencies.sessionStore.getActiveSession();

    if (input.sessionId && !associatedSession) {
      throw new SessionError("SESSION_NOT_FOUND", "Session does not exist.", {
        sessionId: input.sessionId,
      });
    }

    const payload = createWriteFilePatchPayload({
      path: input.path,
      findText: input.findText,
      replaceWith: input.replaceWith,
      ...(input.expectedOccurrences !== undefined
        ? { expectedOccurrences: input.expectedOccurrences }
        : {}),
    });

    if (input.dryRun) {
      const preview = await dependencies.services.fileSystem.previewTextPatch(
        {
          path: input.path,
          findText: input.findText,
          replaceWith: input.replaceWith,
          ...(input.expectedOccurrences !== undefined
            ? { expectedOccurrences: input.expectedOccurrences }
            : {}),
        },
        dependencies.config.maxReadFileBytes,
      );
      const proposal = dependencies.proposalStore.createProposal({
        toolName: "write_file_patch",
        ttlMs: dependencies.config.proposalTtlMs,
        ...(associatedSession ? { sessionId: associatedSession.sessionId } : {}),
        payload,
        metadata: {
          path: preview.path,
          occurrencesChanged: preview.occurrencesChanged,
        },
      });

      return {
        structuredContent: createToolSuccessResult(
          {
            path: preview.path,
            proposalId: proposal.proposalId,
            proposalStatus: proposal.status as ProposalStatus,
            expiresAt: proposal.expiresAt,
            sessionId: proposal.sessionId ?? null,
            occurrencesFound: preview.occurrencesFound,
            occurrencesChanged: preview.occurrencesChanged,
            applied: false,
            dryRun: true,
            beforePreview: preview.beforePreview,
            afterPreview: preview.afterPreview,
          },
          {
            workspaceRoot: dependencies.config.workspaceRoot,
            resultCount: preview.occurrencesChanged,
          },
        ),
        text: [
          `path=${preview.path}`,
          `proposalId=${proposal.proposalId}`,
          `proposalStatus=${proposal.status}`,
          `expiresAt=${proposal.expiresAt}`,
          ...(proposal.sessionId ? [`sessionId=${proposal.sessionId}`] : []),
          `occurrencesFound=${preview.occurrencesFound}`,
          `occurrencesChanged=${preview.occurrencesChanged}`,
          "before:",
          preview.beforePreview,
          "after:",
          preview.afterPreview,
        ].join("\n"),
      };
    }

    if (!input.proposalId) {
      throw new ProposalError(
        "PROPOSAL_ID_REQUIRED",
        "proposalId is required to apply write_file_patch.",
      );
    }

    const proposal = dependencies.proposalStore.getProposal<WriteFilePatchProposalPayload>(input.proposalId);

    if (!proposal) {
      throw new ProposalError("PROPOSAL_NOT_FOUND", "Proposal does not exist.", {
        proposalId: input.proposalId,
      });
    }

    if (proposal.toolName !== "write_file_patch") {
      throw new ProposalError("PROPOSAL_MISMATCH", "Proposal does not belong to write_file_patch.", {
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
      throw new ProposalError("PROPOSAL_MISMATCH", "The requested patch does not match the approved proposal.", {
        proposalId: input.proposalId,
      });
    }

    const appliedPatch = await dependencies.services.fileSystem.applyTextPatch(
      {
        path: input.path,
        findText: input.findText,
        replaceWith: input.replaceWith,
        ...(input.expectedOccurrences !== undefined
          ? { expectedOccurrences: input.expectedOccurrences }
          : {}),
      },
      dependencies.config.maxReadFileBytes,
    );

    dependencies.proposalStore.markApplied(input.proposalId);

    return {
      structuredContent: createToolSuccessResult(
        {
          path: appliedPatch.path,
          proposalId: input.proposalId,
          proposalStatus: "applied" as ProposalStatus,
          expiresAt: proposal.expiresAt,
          sessionId: proposal.sessionId ?? null,
          occurrencesFound: appliedPatch.occurrencesFound,
          occurrencesChanged: appliedPatch.occurrencesChanged,
          applied: true,
          dryRun: false,
          beforePreview: appliedPatch.beforePreview,
          afterPreview: appliedPatch.afterPreview,
        },
        {
          workspaceRoot: dependencies.config.workspaceRoot,
          resultCount: appliedPatch.occurrencesChanged,
        },
      ),
      text: [
        `path=${appliedPatch.path}`,
        `proposalId=${input.proposalId}`,
        "status=applied",
        `occurrencesFound=${appliedPatch.occurrencesFound}`,
        `occurrencesChanged=${appliedPatch.occurrencesChanged}`,
        "before:",
        appliedPatch.beforePreview,
        "after:",
        appliedPatch.afterPreview,
      ].join("\n"),
    };
  },
});
