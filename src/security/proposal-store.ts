import { createHash, randomUUID } from "node:crypto";

import { ProposalError } from "../utils/errors.js";

export type ProposalStatus = "pending" | "approved" | "applied" | "expired";

export interface ProposalRecord<TPayload = unknown> {
  proposalId: string;
  toolName: string;
  createdAt: string;
  expiresAt: string;
  status: ProposalStatus;
  sessionId?: string;
  payload: TPayload;
  metadata?: Record<string, unknown>;
}

export interface CreateProposalInput<TPayload> {
  toolName: string;
  ttlMs: number;
  sessionId?: string;
  payload: TPayload;
  metadata?: Record<string, unknown>;
}

export class InMemoryProposalStore {
  private readonly proposals = new Map<string, ProposalRecord>();

  constructor(private readonly now: () => number = Date.now) {}

  createProposal<TPayload>(input: CreateProposalInput<TPayload>): ProposalRecord<TPayload> {
    const createdAtMs = this.now();
    const proposal: ProposalRecord<TPayload> = {
      proposalId: randomUUID(),
      toolName: input.toolName,
      createdAt: new Date(createdAtMs).toISOString(),
      expiresAt: new Date(createdAtMs + input.ttlMs).toISOString(),
      status: "pending",
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      payload: input.payload,
      ...(input.metadata ? { metadata: input.metadata } : {}),
    };

    this.proposals.set(proposal.proposalId, proposal as ProposalRecord);

    return proposal;
  }

  getProposal<TPayload = unknown>(proposalId: string): ProposalRecord<TPayload> | null {
    const proposal = this.proposals.get(proposalId);

    if (!proposal) {
      return null;
    }

    this.expireIfNeeded(proposal);

    return proposal as ProposalRecord<TPayload>;
  }

  approveProposal<TPayload = unknown>(proposalId: string): ProposalRecord<TPayload> {
    const proposal = this.getExistingProposal<TPayload>(proposalId);

    this.expireIfNeeded(proposal);

    if (proposal.status === "expired") {
      throw new ProposalError("PROPOSAL_EXPIRED", "Proposal has expired.", {
        proposalId,
      });
    }

    if (proposal.status === "approved") {
      throw new ProposalError("PROPOSAL_ALREADY_APPROVED", "Proposal has already been approved.", {
        proposalId,
      });
    }

    if (proposal.status === "applied") {
      throw new ProposalError("PROPOSAL_ALREADY_APPLIED", "Proposal has already been applied.", {
        proposalId,
      });
    }

    proposal.status = "approved";

    return proposal;
  }

  markApplied<TPayload = unknown>(proposalId: string): ProposalRecord<TPayload> {
    const proposal = this.getExistingProposal<TPayload>(proposalId);

    this.expireIfNeeded(proposal);

    if (proposal.status === "expired") {
      throw new ProposalError("PROPOSAL_EXPIRED", "Proposal has expired.", {
        proposalId,
      });
    }

    if (proposal.status === "pending") {
      throw new ProposalError("PROPOSAL_NOT_APPROVED", "Proposal is still pending approval.", {
        proposalId,
      });
    }

    if (proposal.status === "applied") {
      throw new ProposalError("PROPOSAL_ALREADY_APPLIED", "Proposal has already been applied.", {
        proposalId,
      });
    }

    proposal.status = "applied";

    return proposal;
  }

  static createPayloadHash(payload: unknown): string {
    return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  }

  private getExistingProposal<TPayload>(proposalId: string): ProposalRecord<TPayload> {
    const proposal = this.proposals.get(proposalId);

    if (!proposal) {
      throw new ProposalError("PROPOSAL_NOT_FOUND", "Proposal does not exist.", {
        proposalId,
      });
    }

    return proposal as ProposalRecord<TPayload>;
  }

  private expireIfNeeded(proposal: ProposalRecord): void {
    if (
      (proposal.status === "pending" || proposal.status === "approved") &&
      this.now() > Date.parse(proposal.expiresAt)
    ) {
      proposal.status = "expired";
    }
  }
}
