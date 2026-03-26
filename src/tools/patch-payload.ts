import { InMemoryProposalStore } from "../security/proposal-store.js";

export interface WriteFilePatchProposalPayload {
  operationHash: string;
  path: string;
  findText: string;
  replaceWith: string;
  expectedOccurrences: number | null;
}

export function createWriteFilePatchPayload(input: {
  path: string;
  findText: string;
  replaceWith: string;
  expectedOccurrences?: number;
}): WriteFilePatchProposalPayload {
  const payload = {
    path: input.path,
    findText: input.findText,
    replaceWith: input.replaceWith,
    expectedOccurrences: input.expectedOccurrences ?? null,
  };

  return {
    ...payload,
    operationHash: InMemoryProposalStore.createPayloadHash(payload),
  };
}

export interface CommitChangesProposalPayload {
  operationHash: string;
  commitMessage: string;
  allowEmpty: boolean;
}

export function createCommitChangesPayload(input: {
  commitMessage: string;
  allowEmpty?: boolean;
}): CommitChangesProposalPayload {
  const payload = {
    commitMessage: input.commitMessage,
    allowEmpty: input.allowEmpty ?? false,
  };

  return {
    ...payload,
    operationHash: InMemoryProposalStore.createPayloadHash(payload),
  };
}
