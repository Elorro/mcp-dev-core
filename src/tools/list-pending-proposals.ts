import {
  listPendingProposalsDataSchema,
  listPendingProposalsInputSchema,
} from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const listPendingProposalsTool = defineTool({
  name: "list_pending_proposals",
  description: "Lista proposals pendientes o aprobadas aun no aplicadas en forma resumida.",
  security: {
    riskLevel: "low",
    capabilities: ["context_read"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: listPendingProposalsInputSchema,
  outputSchema: createToolResultSchema(listPendingProposalsDataSchema),
  async execute(input, dependencies) {
    const proposals = dependencies.proposalStore.listProposals({
      ...(input.status ? { status: input.status } : {}),
      ...(input.limit !== undefined ? { limit: input.limit } : {}),
    }).map((proposal) => ({
      proposalId: proposal.proposalId,
      toolName: proposal.toolName,
      status: proposal.status,
      createdAt: proposal.createdAt,
      expiresAt: proposal.expiresAt,
      ...(proposal.sessionId ? { sessionId: proposal.sessionId } : {}),
    }));

    return {
      structuredContent: createToolSuccessResult(
        {
          proposals,
        },
        {
          resultCount: proposals.length,
        },
      ),
      text: proposals.length
        ? proposals.map((proposal) => `${proposal.proposalId} ${proposal.toolName} ${proposal.status}`).join("\n")
        : "No proposals found.",
    };
  },
});
