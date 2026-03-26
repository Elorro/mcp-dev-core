import { z } from "zod";

export const emptyInputSchema = z.preprocess(
  (value) => (value === undefined ? {} : value),
  z.object({}).strict(),
);

export const toolMetaSchema = z.object({
  workspaceRoot: z.string().optional(),
  query: z.string().optional(),
  resultCount: z.number().int().nonnegative().optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
  truncated: z.boolean().optional(),
});

export const healthCheckInputSchema = z.object({
  includeTimestamp: z.boolean().optional().default(true),
});

export const readFileInputSchema = z.object({
  path: z.string().trim().min(1),
});

export const listDirectoryInputSchema = z.object({
  path: z.string().trim().min(1).optional().default("."),
});

export const readMultipleFilesInputSchema = z.object({
  paths: z.array(z.string().trim().min(1)).min(1),
});

export const searchCodebaseInputSchema = z.object({
  query: z.string().trim().min(1),
  maxResults: z.number().int().positive().max(200).optional(),
});

export const readProjectOverviewInputSchema = z.object({}).strict();
export const runTestsInputSchema = emptyInputSchema;
export const runLinterInputSchema = emptyInputSchema;
export const writeFilePatchInputSchema = z.object({
  path: z.string().trim().min(1),
  findText: z.string(),
  replaceWith: z.string(),
  expectedOccurrences: z.number().int().positive().optional(),
  sessionId: z.string().uuid().optional(),
  dryRun: z.boolean().optional().default(true),
  proposalId: z.string().uuid().optional(),
});
export const approveProposalInputSchema = z.object({
  proposalId: z.string().uuid(),
});
export const createBranchInputSchema = z.object({
  branchName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^(?!\/)(?!.*\/$)(?!.*\.\.)(?!.*\/\/)[A-Za-z0-9._/-]+$/, "Invalid branch name."),
  checkout: z.boolean().optional().default(true),
});
export const generateCommitMessagePreviewInputSchema = emptyInputSchema;
export const commitChangesInputSchema = z.object({
  commitMessage: z.string().trim().min(1).max(200),
  allowEmpty: z.boolean().optional().default(false),
  proposalId: z.string().uuid().optional(),
  dryRun: z.boolean().optional().default(true),
  sessionId: z.string().uuid().optional(),
});
export const saveArtifactInputSchema = z.object({
  artifactId: z.string().uuid().optional(),
  kind: z.string().trim().min(1),
  title: z.string().trim().min(1),
  content: z.string(),
  sessionId: z.string().uuid().optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  sourceTool: z.string().trim().min(1).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export const listArtifactsInputSchema = z.object({
  kind: z.string().trim().min(1).optional(),
  tag: z.string().trim().min(1).optional(),
  limit: z.number().int().positive().max(100).optional(),
});
export const readArtifactInputSchema = z.object({
  artifactId: z.string().uuid(),
});
export const readSystemStatusInputSchema = z.object({}).strict();
export const listRecentAuditEventsInputSchema = z.object({
  limit: z.number().int().positive().max(100).optional(),
  toolName: z.string().trim().min(1).optional(),
  outcome: z.enum(["success", "error", "blocked"]).optional(),
});
export const listPendingProposalsInputSchema = z.object({
  status: z.enum(["pending", "approved"]).optional(),
  limit: z.number().int().positive().max(100).optional(),
});
export const readStateSnapshotInputSchema = z.object({}).strict();
export const readMetricsSummaryInputSchema = z.object({}).strict();
export const listRecentTracesInputSchema = z.object({
  limit: z.number().int().positive().max(100).optional(),
  toolName: z.string().trim().min(1).optional(),
  outcome: z.enum(["success", "error", "blocked"]).optional(),
});
export const createSessionInputSchema = z.object({
  title: z.string().trim().min(1),
  goal: z.string().trim().min(1).optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  setActive: z.boolean().optional().default(false),
});
export const listSessionsInputSchema = z.object({
  status: z.enum(["active", "paused", "completed"]).optional(),
  tag: z.string().trim().min(1).optional(),
  limit: z.number().int().positive().max(100).optional(),
});
export const readSessionInputSchema = z.object({
  sessionId: z.string().uuid(),
});
export const setActiveSessionInputSchema = z.object({
  sessionId: z.string().uuid(),
});

export const projectScriptSchema = z.object({
  name: z.string(),
  command: z.string(),
});

export const searchMatchSchema = z.object({
  path: z.string(),
  line: z.number().int().positive(),
  snippet: z.string(),
});

export const directoryEntrySchema = z.object({
  name: z.string(),
  relativePath: z.string(),
  kind: z.enum(["file", "directory"]),
});

export const fileReadResultSchema = z.object({
  path: z.string(),
  extension: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  content: z.string(),
});

export const fileReadErrorSchema = z.object({
  path: z.string(),
  code: z.string(),
  message: z.string(),
});

export const gitStatusDataSchema = z.object({
  isGitRepository: z.boolean(),
  currentBranch: z.string().nullable(),
  ahead: z.number().int().nonnegative().nullable(),
  behind: z.number().int().nonnegative().nullable(),
  stagedFiles: z.array(z.string()),
  modifiedFiles: z.array(z.string()),
  untrackedFiles: z.array(z.string()),
});

export const gitChangedFileSchema = z.object({
  path: z.string(),
  changeType: z.enum(["added", "modified", "deleted", "renamed", "untracked"]),
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
});

export const gitDiffSummaryDataSchema = z.object({
  isGitRepository: z.boolean(),
  changedFiles: z.array(gitChangedFileSchema),
  totals: z.object({
    files: z.number().int().nonnegative(),
    additions: z.number().int().nonnegative(),
    deletions: z.number().int().nonnegative(),
  }),
  summary: z.string(),
});
export const createBranchDataSchema = z.object({
  branchName: z.string(),
  currentBranch: z.string().nullable(),
  checkedOut: z.boolean(),
});
export const commitMessagePreviewDataSchema = z.object({
  suggestedMessage: z.string(),
  rationale: z.string(),
  filesConsidered: z.array(z.string()),
  branch: z.string().nullable(),
  sessionId: z.string().uuid().nullable(),
});
export const commitChangesDataSchema = z.object({
  proposalId: z.string().uuid().nullable(),
  proposalStatus: z.enum(["pending", "approved", "applied", "expired"]).nullable(),
  expiresAt: z.string().nullable(),
  sessionId: z.string().uuid().nullable(),
  branch: z.string().nullable(),
  commitMessage: z.string(),
  stagedFiles: z.array(z.string()),
  commitSha: z.string().nullable(),
  summary: z.string(),
  applied: z.boolean(),
  dryRun: z.boolean(),
});

export const processExecutionDataSchema = z.object({
  command: z.array(z.string()),
  exitCode: z.number().int().nullable(),
  stdout: z.string(),
  stderr: z.string(),
  timedOut: z.boolean(),
  truncated: z.boolean(),
});

export const writeFilePatchDataSchema = z.object({
  path: z.string(),
  proposalId: z.string().uuid().nullable(),
  proposalStatus: z.enum(["pending", "approved", "applied", "expired"]).nullable(),
  expiresAt: z.string().nullable(),
  sessionId: z.string().uuid().nullable(),
  occurrencesFound: z.number().int().nonnegative(),
  occurrencesChanged: z.number().int().nonnegative(),
  applied: z.boolean(),
  dryRun: z.boolean(),
  beforePreview: z.string(),
  afterPreview: z.string(),
});

export const approveProposalDataSchema = z.object({
  proposalId: z.string().uuid(),
  toolName: z.string(),
  status: z.enum(["pending", "approved", "applied", "expired"]),
  expiresAt: z.string(),
});
export const proposalSummarySchema = z.object({
  proposalId: z.string().uuid(),
  toolName: z.string(),
  status: z.enum(["pending", "approved", "applied", "expired"]),
  createdAt: z.string(),
  expiresAt: z.string(),
  sessionId: z.string().uuid().optional(),
});
export const auditEventSummarySchema = z.object({
  startedAt: z.string(),
  toolName: z.string(),
  outcome: z.enum(["success", "error", "blocked"]),
  executionMode: z.enum(["safe", "normal", "trusted"]),
  durationMs: z.number().int().nonnegative(),
  securityDecision: z.object({
    allowed: z.boolean(),
    reasonCode: z.enum(["allowed", "execution_mode_blocked", "approval_required"]),
    message: z.string(),
  }),
});
export const traceSummarySchema = z.object({
  traceId: z.string().uuid(),
  toolName: z.string(),
  startedAt: z.string(),
  finishedAt: z.string(),
  durationMs: z.number().int().nonnegative(),
  outcome: z.enum(["success", "error", "blocked"]),
  executionMode: z.enum(["safe", "normal", "trusted"]),
  securityDecision: z.object({
    allowed: z.boolean(),
    reasonCode: z.enum(["allowed", "execution_mode_blocked", "approval_required"]),
    message: z.string(),
  }),
  sessionId: z.string().uuid().optional(),
  proposalId: z.string().uuid().optional(),
});
export const toolMetricsSchema = z.object({
  toolName: z.string(),
  totalInvocations: z.number().int().nonnegative(),
  successCount: z.number().int().nonnegative(),
  errorCount: z.number().int().nonnegative(),
  blockedCount: z.number().int().nonnegative(),
  totalDurationMs: z.number().int().nonnegative(),
  averageDurationMs: z.number().nonnegative(),
  lastInvokedAt: z.string().nullable(),
});
export const artifactSummarySchema = z.object({
  artifactId: z.string().uuid(),
  kind: z.string(),
  title: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  sessionId: z.string().uuid().optional(),
  tags: z.array(z.string()).optional(),
  sourceTool: z.string().optional(),
});
export const artifactDataSchema = artifactSummarySchema.extend({
  content: z.string(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export const saveArtifactDataSchema = z.object({
  artifact: artifactDataSchema,
  action: z.enum(["created", "updated"]),
});
export const listArtifactsDataSchema = z.object({
  artifacts: z.array(artifactSummarySchema),
});
export const readSystemStatusDataSchema = z.object({
  executionMode: z.enum(["safe", "normal", "trusted"]),
  workspaceRoot: z.string(),
  persistenceEnabled: z.boolean(),
  stateDir: z.string().nullable(),
  activeSessionId: z.string().uuid().nullable(),
  counts: z.object({
    artifacts: z.number().int().nonnegative(),
    sessions: z.number().int().nonnegative(),
    proposals: z.object({
      pending: z.number().int().nonnegative(),
      approved: z.number().int().nonnegative(),
      applied: z.number().int().nonnegative(),
      expired: z.number().int().nonnegative(),
    }),
    auditEvents: z.number().int().nonnegative(),
  }),
  uptimeSeconds: z.number().nonnegative(),
});
export const listRecentAuditEventsDataSchema = z.object({
  events: z.array(auditEventSummarySchema),
});
export const listPendingProposalsDataSchema = z.object({
  proposals: z.array(proposalSummarySchema),
});
export const readMetricsSummaryDataSchema = z.object({
  totalInvocations: z.number().int().nonnegative(),
  totalSuccesses: z.number().int().nonnegative(),
  totalErrors: z.number().int().nonnegative(),
  totalBlocked: z.number().int().nonnegative(),
  uptimeSeconds: z.number().nonnegative(),
  topTools: z.array(
    z.object({
      toolName: z.string(),
      totalInvocations: z.number().int().nonnegative(),
    }),
  ),
  toolMetrics: z.array(toolMetricsSchema),
});
export const listRecentTracesDataSchema = z.object({
  traces: z.array(traceSummarySchema),
});
export const sessionDataSchema = z.object({
  sessionId: z.string().uuid(),
  title: z.string(),
  goal: z.string().optional(),
  status: z.enum(["active", "paused", "completed"]),
  createdAt: z.string(),
  updatedAt: z.string(),
  tags: z.array(z.string()).optional(),
  workspaceRoot: z.string(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export const listSessionsDataSchema = z.object({
  sessions: z.array(sessionDataSchema),
  activeSessionId: z.string().uuid().nullable(),
});
export const readStateSnapshotDataSchema = z.object({
  activeSession: sessionDataSchema.nullable(),
  artifactCount: z.number().int().nonnegative(),
  sessionCount: z.number().int().nonnegative(),
  proposalCounts: z.object({
    pending: z.number().int().nonnegative(),
    approved: z.number().int().nonnegative(),
    applied: z.number().int().nonnegative(),
    expired: z.number().int().nonnegative(),
  }),
  persistence: z.object({
    enabled: z.boolean(),
    stateDir: z.string().nullable(),
  }),
});

export const projectOverviewDataSchema = z.object({
  projectName: z.string().nullable(),
  projectType: z.string().nullable(),
  packageManager: z.string().nullable(),
  hasPackageJson: z.boolean(),
  hasTsconfig: z.boolean(),
  hasReadme: z.boolean(),
  hasGit: z.boolean(),
  scripts: z.array(projectScriptSchema),
  topLevelEntries: z.array(z.string()),
  summary: z.array(z.string()),
});
