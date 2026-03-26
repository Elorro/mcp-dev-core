import { approveProposalDataSchema, approveProposalInputSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const approveProposalTool = defineTool({
  name: "approve_proposal",
  description: "Aprueba una proposal sensible previamente generada en el store local en memoria.",
  security: {
    riskLevel: "medium",
    capabilities: ["proposal_approve"],
    requiresApproval: false,
    allowedExecutionModes: ["trusted"],
  },
  inputSchema: approveProposalInputSchema,
  outputSchema: createToolResultSchema(approveProposalDataSchema),
  async execute(input, dependencies) {
    const proposal = dependencies.proposalStore.approveProposal(input.proposalId);

    return {
      structuredContent: createToolSuccessResult(
        {
          proposalId: proposal.proposalId,
          toolName: proposal.toolName,
          status: proposal.status,
          expiresAt: proposal.expiresAt,
        },
        {
          resultCount: 1,
        },
      ),
      text: [
        `proposalId=${proposal.proposalId}`,
        `toolName=${proposal.toolName}`,
        `status=${proposal.status}`,
        `expiresAt=${proposal.expiresAt}`,
      ].join("\n"),
    };
  },
});
