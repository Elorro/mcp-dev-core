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
