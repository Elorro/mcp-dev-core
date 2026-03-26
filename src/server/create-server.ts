import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { InMemoryArtifactStore } from "../context/artifact-store.js";
import { InMemorySessionStore } from "../context/session-store.js";
import { InMemoryMetricsStore } from "../observability/metrics-store.js";
import { InMemoryTraceStore } from "../observability/trace-store.js";
import { InMemoryAuditBuffer } from "../security/audit-buffer.js";
import { FileSystemService } from "../services/filesystem-service.js";
import { GitService } from "../services/git-service.js";
import { ProcessService } from "../services/process-service.js";
import { ProjectService } from "../services/project-service.js";
import { InMemoryProposalStore } from "../security/proposal-store.js";
import { SecurityGate } from "../security/security-gate.js";
import { JsonFileStateStorage } from "../state/json-file-state-storage.js";
import { registerTools } from "../tools/index.js";
import type { AppConfig } from "../types/common.js";
import type { Logger } from "./logger.js";

export function createServer(config: AppConfig, logger: Logger): McpServer {
  const server = new McpServer({
    name: config.serverName,
    version: config.serverVersion,
  });
  const fileSystem = new FileSystemService(config.workspaceRoot);
  const artifactStateStorage = new JsonFileStateStorage({
    enabled: config.persistenceEnabled,
    stateDir: config.stateDir,
    fileName: "artifacts.json",
    createEmpty: () => ({
      artifacts: [],
    }),
    parseSnapshot: InMemoryArtifactStore.parseSnapshot,
  });
  const sessionStateStorage = new JsonFileStateStorage({
    enabled: config.persistenceEnabled,
    stateDir: config.stateDir,
    fileName: "sessions.json",
    createEmpty: () => ({
      sessions: [],
      activeSessionId: null,
    }),
    parseSnapshot: InMemorySessionStore.parseSnapshot,
  });
  const proposalStateStorage = new JsonFileStateStorage({
    enabled: config.persistenceEnabled,
    stateDir: config.stateDir,
    fileName: "proposals.json",
    createEmpty: () => ({
      proposals: [],
    }),
    parseSnapshot: InMemoryProposalStore.parseSnapshot,
  });

  registerTools(server, {
    config,
    logger,
    securityGate: new SecurityGate(),
    auditBuffer: new InMemoryAuditBuffer(),
    metricsStore: new InMemoryMetricsStore(),
    traceStore: new InMemoryTraceStore(),
    artifactStore: new InMemoryArtifactStore(artifactStateStorage),
    sessionStore: new InMemorySessionStore(sessionStateStorage),
    proposalStore: new InMemoryProposalStore(Date.now, proposalStateStorage),
    services: {
      fileSystem,
      git: new GitService(config.workspaceRoot),
      process: new ProcessService(config.workspaceRoot),
      project: new ProjectService(fileSystem),
    },
  });

  return server;
}
