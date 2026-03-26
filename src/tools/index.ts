import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { registerToolDefinition } from "./define-tool.js";
import { approveProposalTool } from "./approve-proposal.js";
import { commitChangesTool } from "./commit-changes.js";
import { createBranchTool } from "./create-branch.js";
import { createSessionTool } from "./create-session.js";
import { generateCommitMessagePreviewTool } from "./generate-commit-message-preview.js";
import { gitDiffSummaryTool } from "./git-diff-summary.js";
import { gitStatusTool } from "./git-status.js";
import { healthCheckTool } from "./health-check.js";
import { listDirectoryTool } from "./list-directory.js";
import { listArtifactsTool } from "./list-artifacts.js";
import { listPendingProposalsTool } from "./list-pending-proposals.js";
import { listRecentAuditEventsTool } from "./list-recent-audit-events.js";
import { listRecentTracesTool } from "./list-recent-traces.js";
import { listSessionsTool } from "./list-sessions.js";
import { readFileTool } from "./read-file.js";
import { readArtifactTool } from "./read-artifact.js";
import { readMetricsSummaryTool } from "./read-metrics-summary.js";
import { readSessionTool } from "./read-session.js";
import { readStateSnapshotTool } from "./read-state-snapshot.js";
import { readSystemStatusTool } from "./read-system-status.js";
import { readMultipleFilesTool } from "./read-multiple-files.js";
import { readProjectOverviewTool } from "./read-project-overview.js";
import { runLinterTool } from "./run-linter.js";
import { runTestsTool } from "./run-tests.js";
import { saveArtifactTool } from "./save-artifact.js";
import { searchCodebaseTool } from "./search-codebase.js";
import { setActiveSessionTool } from "./set-active-session.js";
import { writeFilePatchTool } from "./write-file-patch.js";
import type { ToolDependencies } from "./types.js";

const toolDefinitions = [
  healthCheckTool,
  createBranchTool,
  generateCommitMessagePreviewTool,
  commitChangesTool,
  readSystemStatusTool,
  readMetricsSummaryTool,
  listRecentAuditEventsTool,
  listRecentTracesTool,
  listPendingProposalsTool,
  readStateSnapshotTool,
  createSessionTool,
  listSessionsTool,
  readSessionTool,
  setActiveSessionTool,
  readProjectOverviewTool,
  listArtifactsTool,
  readArtifactTool,
  saveArtifactTool,
  listDirectoryTool,
  readFileTool,
  readMultipleFilesTool,
  searchCodebaseTool,
  gitStatusTool,
  gitDiffSummaryTool,
  runTestsTool,
  runLinterTool,
  writeFilePatchTool,
  approveProposalTool,
] as const;

export function registerTools(server: McpServer, dependencies: ToolDependencies): void {
  for (const toolDefinition of toolDefinitions) {
    registerToolDefinition(server, toolDefinition, dependencies);
  }
}
