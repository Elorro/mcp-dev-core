import { z } from "zod";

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
export const runTestsInputSchema = z.undefined();
export const runLinterInputSchema = z.undefined();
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
