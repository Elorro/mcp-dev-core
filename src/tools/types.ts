import type { InMemoryArtifactStore } from "../context/artifact-store.js";
import type { InMemorySessionStore } from "../context/session-store.js";
import type { InMemoryMetricsStore } from "../observability/metrics-store.js";
import type { InMemoryTraceStore } from "../observability/trace-store.js";
import type { Logger } from "../server/logger.js";
import type { InMemoryAuditBuffer } from "../security/audit-buffer.js";
import type { InMemoryProposalStore } from "../security/proposal-store.js";
import type { SecurityGate } from "../security/security-gate.js";
import type { FileSystemService } from "../services/filesystem-service.js";
import type { GitService } from "../services/git-service.js";
import type { ProcessService } from "../services/process-service.js";
import type { ProjectService } from "../services/project-service.js";
import type { AppConfig } from "../types/common.js";

export interface ToolDependencies {
  config: AppConfig;
  logger: Logger;
  securityGate: SecurityGate;
  auditBuffer: InMemoryAuditBuffer;
  metricsStore: InMemoryMetricsStore;
  traceStore: InMemoryTraceStore;
  artifactStore: InMemoryArtifactStore;
  sessionStore: InMemorySessionStore;
  proposalStore: InMemoryProposalStore;
  services: {
    fileSystem: FileSystemService;
    git: GitService;
    process: ProcessService;
    project: ProjectService;
  };
}
