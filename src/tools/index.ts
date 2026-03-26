import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { registerToolDefinition } from "./define-tool.js";
import { approveProposalTool } from "./approve-proposal.js";
import { createSessionTool } from "./create-session.js";
import { gitDiffSummaryTool } from "./git-diff-summary.js";
import { gitStatusTool } from "./git-status.js";
import { healthCheckTool } from "./health-check.js";
import { listDirectoryTool } from "./list-directory.js";
import { listArtifactsTool } from "./list-artifacts.js";
import { listSessionsTool } from "./list-sessions.js";
import { readFileTool } from "./read-file.js";
import { readArtifactTool } from "./read-artifact.js";
import { readSessionTool } from "./read-session.js";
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
