import type { GitDiffSummary, GitStatusSummary } from "../services/git-service.js";

export interface CommitMessagePreview {
  suggestedMessage: string;
  rationale: string;
  filesConsidered: string[];
}

function inferCommitPrefix(status: GitStatusSummary, diff: GitDiffSummary): string {
  const stagedFiles = status.stagedFiles;

  if (stagedFiles.some((file) => file.startsWith("tests/") || file.includes(".test."))) {
    return "test";
  }

  if (stagedFiles.some((file) => file === "README.md" || file.startsWith(".github/"))) {
    return "docs";
  }

  if (diff.changedFiles.some((file) => file.changeType === "deleted")) {
    return "refactor";
  }

  return "chore";
}

export function buildCommitMessagePreview(
  status: GitStatusSummary,
  diff: GitDiffSummary,
  activeSessionTitle?: string,
): CommitMessagePreview {
  const filesConsidered = status.stagedFiles.length > 0
    ? status.stagedFiles
    : diff.changedFiles.map((file) => file.path);
  const prefix = inferCommitPrefix(status, diff);
  const scopeSource = filesConsidered[0]?.split("/")[0] ?? "workspace";
  const scope = scopeSource.replace(/[^a-z0-9_-]/giu, "").toLowerCase() || "workspace";
  const summaryBase = activeSessionTitle?.trim()
    ? activeSessionTitle.trim().toLowerCase()
    : filesConsidered.length === 1
      ? `update ${filesConsidered[0]}`
      : `update ${filesConsidered.length} staged files`;

  return {
    suggestedMessage: `${prefix}(${scope}): ${summaryBase}`,
    rationale: activeSessionTitle
      ? `Used active session title and ${filesConsidered.length} staged files to draft the message.`
      : `Used ${filesConsidered.length} staged files and current diff summary to draft the message.`,
    filesConsidered,
  };
}
