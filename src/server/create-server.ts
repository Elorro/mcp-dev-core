import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { InMemoryArtifactStore } from "../context/artifact-store.js";
import { InMemorySessionStore } from "../context/session-store.js";
import { FileSystemService } from "../services/filesystem-service.js";
import { GitService } from "../services/git-service.js";
import { ProcessService } from "../services/process-service.js";
import { ProjectService } from "../services/project-service.js";
import { InMemoryProposalStore } from "../security/proposal-store.js";
import { SecurityGate } from "../security/security-gate.js";
import { registerTools } from "../tools/index.js";
import type { AppConfig } from "../types/common.js";
import type { Logger } from "./logger.js";

export function createServer(config: AppConfig, logger: Logger): McpServer {
  const server = new McpServer({
    name: config.serverName,
    version: config.serverVersion,
  });
  const fileSystem = new FileSystemService(config.workspaceRoot);

  registerTools(server, {
    config,
    logger,
    securityGate: new SecurityGate(),
    artifactStore: new InMemoryArtifactStore(),
    sessionStore: new InMemorySessionStore(),
    proposalStore: new InMemoryProposalStore(),
    services: {
      fileSystem,
      git: new GitService(config.workspaceRoot),
      process: new ProcessService(config.workspaceRoot),
      project: new ProjectService(fileSystem),
    },
  });

  return server;
}
