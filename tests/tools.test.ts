import { execFile } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { InMemoryArtifactStore } from "../src/context/artifact-store.js";
import { InMemorySessionStore } from "../src/context/session-store.js";
import { InMemoryMetricsStore } from "../src/observability/metrics-store.js";
import { InMemoryTraceStore } from "../src/observability/trace-store.js";
import { InMemoryAuditBuffer } from "../src/security/audit-buffer.js";
import { InMemoryProposalStore } from "../src/security/proposal-store.js";
import { SecurityGate } from "../src/security/security-gate.js";
import {
  emptyInputSchema,
  generateCommitMessagePreviewInputSchema,
  runLinterInputSchema,
  runTestsInputSchema,
} from "../src/schemas/tools.js";
import { createLogger } from "../src/server/logger.js";
import type { Logger } from "../src/server/logger.js";
import { approveProposalTool } from "../src/tools/approve-proposal.js";
import { commitChangesTool } from "../src/tools/commit-changes.js";
import { createSessionTool } from "../src/tools/create-session.js";
import { createBranchTool } from "../src/tools/create-branch.js";
import { FileSystemService } from "../src/services/filesystem-service.js";
import { GitService } from "../src/services/git-service.js";
import { ProcessService } from "../src/services/process-service.js";
import { ProjectService } from "../src/services/project-service.js";
import { defineTool, executeToolPipeline } from "../src/tools/define-tool.js";
import { generateCommitMessagePreviewTool } from "../src/tools/generate-commit-message-preview.js";
import { gitDiffSummaryTool } from "../src/tools/git-diff-summary.js";
import { gitStatusTool } from "../src/tools/git-status.js";
import { listDirectoryTool } from "../src/tools/list-directory.js";
import { listArtifactsTool } from "../src/tools/list-artifacts.js";
import { listPendingProposalsTool } from "../src/tools/list-pending-proposals.js";
import { listRecentAuditEventsTool } from "../src/tools/list-recent-audit-events.js";
import { listRecentTracesTool } from "../src/tools/list-recent-traces.js";
import { listSessionsTool } from "../src/tools/list-sessions.js";
import { readFileTool } from "../src/tools/read-file.js";
import { readArtifactTool } from "../src/tools/read-artifact.js";
import { readMetricsSummaryTool } from "../src/tools/read-metrics-summary.js";
import { readMultipleFilesTool } from "../src/tools/read-multiple-files.js";
import { readProjectOverviewTool } from "../src/tools/read-project-overview.js";
import { readSessionTool } from "../src/tools/read-session.js";
import { readStateSnapshotTool } from "../src/tools/read-state-snapshot.js";
import { readSystemStatusTool } from "../src/tools/read-system-status.js";
import { runLinterTool } from "../src/tools/run-linter.js";
import { runTestsTool } from "../src/tools/run-tests.js";
import { saveArtifactTool } from "../src/tools/save-artifact.js";
import { searchCodebaseTool } from "../src/tools/search-codebase.js";
import { setActiveSessionTool } from "../src/tools/set-active-session.js";
import { writeFilePatchTool } from "../src/tools/write-file-patch.js";
import type { AppConfig } from "../src/types/common.js";

const execFileAsync = promisify(execFile);

function expectToolSuccess<TData>(result: {
  structuredContent:
    | {
        ok: true;
        data: TData;
      }
    | {
        ok: false;
        error: unknown;
      };
}): TData {
  expect(result.structuredContent.ok).toBe(true);

  if (!result.structuredContent.ok) {
    throw new Error("Expected successful structured content.");
  }

  return result.structuredContent.data;
}

describe("tool services and handlers", () => {
  let workspaceRoot: string;
  let config: AppConfig;
  let fileSystem: FileSystemService;
  let gitService: GitService;
  let processService: ProcessService;
  let projectService: ProjectService;
  let auditBuffer: InMemoryAuditBuffer;
  let metricsStore: InMemoryMetricsStore;
  let traceStore: InMemoryTraceStore;
  let artifactStore: InMemoryArtifactStore;
  let sessionStore: InMemorySessionStore;
  let proposalStore: InMemoryProposalStore;

  const createDependencies = (
    overrides?: Partial<AppConfig> & {
      logger?: Logger;
      git?: Partial<GitService>;
      process?: Pick<ProcessService, "runApprovedCommand">;
      auditBuffer?: InMemoryAuditBuffer;
      metricsStore?: InMemoryMetricsStore;
      traceStore?: InMemoryTraceStore;
      artifactStore?: InMemoryArtifactStore;
      sessionStore?: InMemorySessionStore;
      proposalStore?: InMemoryProposalStore;
    },
  ) => ({
    config: {
      ...config,
      ...overrides,
    },
    logger: overrides?.logger ?? createLogger("error"),
    securityGate: new SecurityGate(),
    auditBuffer: overrides?.auditBuffer ?? auditBuffer,
    metricsStore: overrides?.metricsStore ?? metricsStore,
    traceStore: overrides?.traceStore ?? traceStore,
    artifactStore: overrides?.artifactStore ?? artifactStore,
    sessionStore: overrides?.sessionStore ?? sessionStore,
    proposalStore: overrides?.proposalStore ?? proposalStore,
    services: {
      fileSystem,
      git: (overrides?.git ?? gitService) as GitService,
      process: (overrides?.process ?? processService) as ProcessService,
      project: projectService,
    },
  });

  beforeEach(async () => {
    workspaceRoot = await mkdtemp(join(tmpdir(), "mcp-dev-core-"));
    await mkdir(join(workspaceRoot, "src"));
    await mkdir(join(workspaceRoot, "node_modules"));
    await mkdir(join(workspaceRoot, ".git"));

    await writeFile(join(workspaceRoot, "package-lock.json"), "{}\n");
    await writeFile(
      join(workspaceRoot, "package.json"),
      JSON.stringify(
        {
          name: "example-app",
          scripts: {
            dev: "tsx watch src/index.ts",
            test: "vitest run",
          },
          dependencies: {
            react: "^19.0.0",
          },
          devDependencies: {
            typescript: "^5.0.0",
          },
        },
        null,
        2,
      ),
    );
    await writeFile(join(workspaceRoot, "README.md"), "# Example App\n");
    await writeFile(join(workspaceRoot, "tsconfig.json"), "{\n  \"compilerOptions\": {}\n}\n");
    await writeFile(
      join(workspaceRoot, "src", "index.ts"),
      "export const greeting = 'hello world';\nconsole.log(greeting);\n",
    );
    await writeFile(join(workspaceRoot, "src", "second.ts"), "export const second = 2;\n");
    await writeFile(join(workspaceRoot, "node_modules", "ignored.ts"), "hello world\n");

    config = {
      serverName: "mcp-dev-core-test",
      serverVersion: "0.1.0-test",
      logLevel: "debug",
      executionMode: "safe",
      workspaceRoot,
      persistenceEnabled: false,
      stateDir: join(workspaceRoot, ".mcp-dev-core", "state"),
      maxReadFileBytes: 32_768,
      maxReadMultipleFiles: 3,
      maxReadMultipleFilesTotalBytes: 128,
      processTimeoutMs: 1_000,
      processMaxStdoutBytes: 128,
      processMaxStderrBytes: 128,
      proposalTtlMs: 60_000,
      searchMaxResults: 20,
      searchMaxFileBytes: 32_768,
      overviewMaxEntries: 20,
      listDirectoryMaxEntries: 20,
    };

    fileSystem = new FileSystemService(workspaceRoot);
    gitService = new GitService(workspaceRoot);
    processService = new ProcessService(workspaceRoot);
    projectService = new ProjectService(fileSystem);
    auditBuffer = new InMemoryAuditBuffer();
    metricsStore = new InMemoryMetricsStore();
    traceStore = new InMemoryTraceStore();
    artifactStore = new InMemoryArtifactStore();
    sessionStore = new InMemorySessionStore();
    proposalStore = new InMemoryProposalStore();
  });

  afterEach(async () => {
    await rm(workspaceRoot, { recursive: true, force: true });
  });

  it("blocks path traversal outside the workspace", async () => {
    await expect(fileSystem.resolveWithinWorkspace("../outside.txt")).rejects.toThrow(
      /workspace/i,
    );
  });

  it("reads a workspace text file successfully", async () => {
    const result = await readFileTool.execute({ path: "src/index.ts" }, createDependencies());

    const data = expectToolSuccess(result);
    expect(data.path).toBe("src/index.ts");
    expect(data.content).toContain("hello world");
  });

  it("searches the codebase while ignoring excluded directories", async () => {
    const result = await searchCodebaseTool.execute(
      { query: "hello world" },
      createDependencies(),
    );

    const data = expectToolSuccess(result);
    expect(data.matches).toHaveLength(1);
    expect(data.matches[0]?.path).toBe("src/index.ts");
  });

  it("builds a basic project overview from the workspace", async () => {
    const result = await readProjectOverviewTool.execute({}, createDependencies());

    const data = expectToolSuccess(result);
    expect(data.projectName).toBe("example-app");
    expect(data.projectType).toBe("react");
    expect(data.packageManager).toBe("npm");
  });

  it("reads system status with basic counts", async () => {
    await createSessionTool.execute(
      {
        title: "Status session",
        setActive: true,
      },
      createDependencies({
        executionMode: "normal",
      }),
    );
    await saveArtifactTool.execute(
      {
        kind: "note",
        title: "Artifact",
        content: "content",
      },
      createDependencies({
        executionMode: "normal",
      }),
    );

    const result = await readSystemStatusTool.execute({}, createDependencies());
    const data = expectToolSuccess(result);

    expect(data.executionMode).toBe("safe");
    expect(data.counts.artifacts).toBe(1);
    expect(data.counts.sessions).toBe(1);
    expect(data.activeSessionId).toBeTruthy();
  });

  it("saves a new artifact", async () => {
    const result = await saveArtifactTool.execute(
      {
        kind: "note",
        title: "Current plan",
        content: "Implement artifact store",
        tags: ["phase-7", "planning"],
        sourceTool: "read_project_overview",
      },
      createDependencies({
        executionMode: "normal",
      }),
    );

    const data = expectToolSuccess(result);
    expect(data.action).toBe("created");
    expect(data.artifact.kind).toBe("note");
    expect(data.artifact.artifactId).toBeTruthy();
  });

  it("creates a session", async () => {
    const result = await createSessionTool.execute(
      {
        title: "Phase 8 work",
        goal: "Implement sessions",
        setActive: true,
        tags: ["phase-8"],
      },
      createDependencies({
        executionMode: "normal",
      }),
    );

    const data = expectToolSuccess(result);
    expect(data.title).toBe("Phase 8 work");
    expect(data.status).toBe("active");
  });

  it("lists sessions", async () => {
    await createSessionTool.execute(
      {
        title: "Phase 8 work",
        tags: ["phase-8"],
        setActive: false,
      },
      createDependencies({
        executionMode: "normal",
      }),
    );

    const result = await listSessionsTool.execute({}, createDependencies());
    const data = expectToolSuccess(result);

    expect(data.sessions).toHaveLength(1);
    expect(data.sessions[0]?.title).toBe("Phase 8 work");
  });

  it("reads a session by id", async () => {
    const createResult = await createSessionTool.execute(
      {
        title: "Phase 8 work",
        setActive: false,
      },
      createDependencies({
        executionMode: "normal",
      }),
    );
    const session = expectToolSuccess(createResult);

    const readResult = await readSessionTool.execute(
      {
        sessionId: session.sessionId,
      },
      createDependencies(),
    );
    const readSession = expectToolSuccess(readResult);

    expect(readSession.sessionId).toBe(session.sessionId);
    expect(readSession.title).toBe("Phase 8 work");
  });

  it("sets a single active session and pauses the previous one", async () => {
    const first = expectToolSuccess(await createSessionTool.execute(
      {
        title: "First session",
        setActive: true,
      },
      createDependencies({
        executionMode: "normal",
      }),
    ));
    const second = expectToolSuccess(await createSessionTool.execute(
      {
        title: "Second session",
        setActive: false,
      },
      createDependencies({
        executionMode: "normal",
      }),
    ));

    const result = await setActiveSessionTool.execute(
      {
        sessionId: second.sessionId,
      },
      createDependencies({
        executionMode: "normal",
      }),
    );
    const active = expectToolSuccess(result);

    expect(active.sessionId).toBe(second.sessionId);
    expect(active.status).toBe("active");
    expect(sessionStore.getSession(first.sessionId)?.status).toBe("paused");
  });

  it("fails clearly when a session does not exist", async () => {
    const result = await executeToolPipeline(
      readSessionTool,
      { sessionId: "3617e609-3e8f-44af-bf1a-4fa7d81ca948" },
      createDependencies(),
    );

    expect(result.isError).toBe(true);
  });

  it("fails when set_active_session receives an unknown sessionId", async () => {
    const result = await executeToolPipeline(
      setActiveSessionTool,
      { sessionId: "4a86dc25-5af9-44a4-8bb3-afd9356e5fe7" },
      createDependencies({
        executionMode: "normal",
      }),
    );

    expect(result.isError).toBe(true);
  });

  it("updates an existing artifact", async () => {
    const createResult = await saveArtifactTool.execute(
      {
        kind: "note",
        title: "Current plan",
        content: "Initial content",
      },
      createDependencies({
        executionMode: "normal",
      }),
    );
    const created = expectToolSuccess(createResult);

    const updateResult = await saveArtifactTool.execute(
      {
        artifactId: created.artifact.artifactId,
        kind: "note",
        title: "Current plan",
        content: "Updated content",
        tags: ["updated"],
      },
      createDependencies({
        executionMode: "normal",
      }),
    );

    const updated = expectToolSuccess(updateResult);
    expect(updated.action).toBe("updated");
    expect(updated.artifact.artifactId).toBe(created.artifact.artifactId);
    expect(updated.artifact.content).toBe("Updated content");
  });

  it("associates an artifact with a sessionId", async () => {
    const session = expectToolSuccess(await createSessionTool.execute(
      {
        title: "Artifact session",
        setActive: false,
      },
      createDependencies({
        executionMode: "normal",
      }),
    ));

    const result = await saveArtifactTool.execute(
      {
        kind: "note",
        title: "Attached note",
        content: "Linked to session",
        sessionId: session.sessionId,
      },
      createDependencies({
        executionMode: "normal",
      }),
    );

    const data = expectToolSuccess(result);
    expect(data.artifact.sessionId).toBe(session.sessionId);
  });

  it("lists artifacts with summary data", async () => {
    await saveArtifactTool.execute(
      {
        kind: "note",
        title: "Architecture",
        content: "Context",
        tags: ["phase-7"],
      },
      createDependencies({
        executionMode: "normal",
      }),
    );

    const result = await listArtifactsTool.execute({ tag: "phase-7" }, createDependencies());
    const data = expectToolSuccess(result);

    expect(data.artifacts).toHaveLength(1);
    expect(data.artifacts[0]?.title).toBe("Architecture");
  });

  it("reads an artifact by id", async () => {
    const createResult = await saveArtifactTool.execute(
      {
        kind: "summary",
        title: "Sprint notes",
        content: "Artifact content",
      },
      createDependencies({
        executionMode: "normal",
      }),
    );
    const created = expectToolSuccess(createResult);

    const readResult = await readArtifactTool.execute(
      { artifactId: created.artifact.artifactId },
      createDependencies(),
    );
    const artifact = expectToolSuccess(readResult);

    expect(artifact.title).toBe("Sprint notes");
    expect(artifact.content).toBe("Artifact content");
  });

  it("fails clearly when an artifact does not exist", async () => {
    const result = await executeToolPipeline(
      readArtifactTool,
      { artifactId: "d78aa45a-77de-43c2-a6b5-c3c7a45ab2de" },
      createDependencies(),
    );

    expect(result.isError).toBe(true);
  });

  it("blocks save_artifact in safe mode", async () => {
    const result = await executeToolPipeline(
      saveArtifactTool,
      {
        kind: "note",
        title: "Blocked",
        content: "Should not persist",
      },
      createDependencies(),
    );

    expect(result.isError).toBe(true);
  });

  it("allows a tool in safe mode when the policy permits it", async () => {
    const result = await executeToolPipeline(
      readFileTool,
      { path: "src/index.ts" },
      createDependencies(),
    );

    expect(result.isError).toBeUndefined();
  });

  it("blocks a tool when the execution mode does not allow it", async () => {
    const restrictedTool = defineTool({
      name: "restricted_process_tool",
      description: "Restricted test tool.",
      security: {
        riskLevel: "high",
        capabilities: ["process_run"],
        requiresApproval: false,
        allowedExecutionModes: ["trusted"],
      },
      inputSchema: z.object({}).strict(),
      outputSchema: z.discriminatedUnion("ok", [
        z.object({
          ok: z.literal(true),
          data: z.object({
            value: z.string(),
          }),
        }),
        z.object({
          ok: z.literal(false),
          error: z.object({
            code: z.string(),
            message: z.string(),
          }),
        }),
      ]),
      async execute() {
        return {
          structuredContent: {
            ok: true as const,
            data: {
              value: "should not run",
            },
          },
          text: "should not run",
        };
      },
    });

    const result = await executeToolPipeline(restrictedTool, {}, createDependencies());

    expect(result.isError).toBe(true);
  });

  it("returns the correct security decision from the gate", () => {
    const gate = new SecurityGate();
    const decision = gate.evaluate(
      {
        riskLevel: "medium",
        capabilities: ["process_run"],
        requiresApproval: false,
        allowedExecutionModes: ["normal", "trusted"],
      },
      "safe",
    );

    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("execution_mode_blocked");
  });

  it("lists a directory without recursion", async () => {
    const result = await listDirectoryTool.execute({ path: "src" }, createDependencies());

    const data = expectToolSuccess(result);
    expect(data.entries.map((entry) => entry.relativePath)).toEqual(["src/index.ts", "src/second.ts"]);
  });

  it("lists the workspace root when path is dot", async () => {
    const result = await listDirectoryTool.execute({ path: "." }, createDependencies());

    const data = expectToolSuccess(result);
    expect(data.entries.some((entry) => entry.relativePath === "src")).toBe(true);
    expect(data.entries.some((entry) => entry.relativePath === "README.md")).toBe(true);
  });

  it("reads multiple files and reports per-file errors", async () => {
    const result = await readMultipleFilesTool.execute(
      { paths: ["src/index.ts", "missing.ts", "src/second.ts"] },
      createDependencies(),
    );

    const data = expectToolSuccess(result);
    expect(data.files).toHaveLength(2);
    expect(data.errors).toHaveLength(1);
  });

  it("returns git status for a valid repository", async () => {
    await execFileAsync("git", ["init"], { cwd: workspaceRoot });
    await execFileAsync("git", ["config", "user.name", "Test User"], { cwd: workspaceRoot });
    await execFileAsync("git", ["config", "user.email", "test@example.com"], { cwd: workspaceRoot });
    await execFileAsync("git", ["add", "package.json", "src/index.ts"], { cwd: workspaceRoot });
    await execFileAsync("git", ["commit", "-m", "init"], { cwd: workspaceRoot });
    await writeFile(join(workspaceRoot, "src", "index.ts"), "export const greeting = 'updated';\n");
    await writeFile(join(workspaceRoot, "new-file.ts"), "export const value = 1;\n");

    const result = await gitStatusTool.execute({}, createDependencies());
    const data = expectToolSuccess(result);

    expect(data.isGitRepository).toBe(true);
    expect(data.modifiedFiles).toContain("src/index.ts");
  });

  it("returns a diff summary for a repository with changes", async () => {
    await execFileAsync("git", ["init"], { cwd: workspaceRoot });
    await execFileAsync("git", ["config", "user.name", "Test User"], { cwd: workspaceRoot });
    await execFileAsync("git", ["config", "user.email", "test@example.com"], { cwd: workspaceRoot });
    await execFileAsync("git", ["add", "package.json", "src/index.ts"], { cwd: workspaceRoot });
    await execFileAsync("git", ["commit", "-m", "init"], { cwd: workspaceRoot });
    await writeFile(join(workspaceRoot, "src", "index.ts"), "export const greeting = 'updated';\n");

    const result = await gitDiffSummaryTool.execute({}, createDependencies());
    const data = expectToolSuccess(result);

    expect(data.isGitRepository).toBe(true);
    expect(data.changedFiles.length).toBeGreaterThan(0);
  });

  it("lists recent audit events with a limit", async () => {
    await executeToolPipeline(
      readFileTool,
      { path: "src/index.ts" },
      createDependencies(),
    );
    await executeToolPipeline(
      readProjectOverviewTool,
      {},
      createDependencies(),
    );

    const result = await listRecentAuditEventsTool.execute(
      {
        limit: 1,
      },
      createDependencies(),
    );
    const data = expectToolSuccess(result);

    expect(data.events).toHaveLength(1);
  });

  it("accumulates metrics across pipeline invocations", async () => {
    await executeToolPipeline(
      readFileTool,
      { path: "src/index.ts" },
      createDependencies(),
    );
    await executeToolPipeline(
      readProjectOverviewTool,
      {},
      createDependencies(),
    );
    await executeToolPipeline(
      runTestsTool,
      undefined,
      createDependencies(),
    );

    const result = await readMetricsSummaryTool.execute({}, createDependencies());
    const data = expectToolSuccess(result);

    expect(data.totalInvocations).toBe(3);
    expect(data.totalBlocked).toBe(1);
    expect(data.toolMetrics.some((metrics) => metrics.toolName === "read_file")).toBe(true);
  });

  it("lists recent traces with limit and filters", async () => {
    await executeToolPipeline(
      readFileTool,
      { path: "src/index.ts" },
      createDependencies(),
    );
    await executeToolPipeline(
      readProjectOverviewTool,
      {},
      createDependencies(),
    );
    await executeToolPipeline(
      runTestsTool,
      undefined,
      createDependencies(),
    );

    const limitedResult = await listRecentTracesTool.execute(
      {
        limit: 2,
      },
      createDependencies(),
    );
    const limitedData = expectToolSuccess(limitedResult);
    expect(limitedData.traces).toHaveLength(2);

    const filteredResult = await listRecentTracesTool.execute(
      {
        toolName: "run_tests",
        outcome: "blocked",
      },
      createDependencies(),
    );
    const filteredData = expectToolSuccess(filteredResult);
    expect(filteredData.traces).toHaveLength(1);
    expect(filteredData.traces[0]?.toolName).toBe("run_tests");
    expect(filteredData.traces[0]?.outcome).toBe("blocked");
  });

  it("creates a branch through the git service", async () => {
    const mockGit: Partial<GitService> = {
      async createBranch(branchName, checkout = true) {
        return {
          branchName,
          currentBranch: checkout ? branchName : "main",
          checkedOut: checkout,
        };
      },
    };

    const result = await createBranchTool.execute(
      {
        branchName: "feature/session-polish",
        checkout: true,
      },
      createDependencies({
        executionMode: "normal",
        git: mockGit,
      }),
    );
    const data = expectToolSuccess(result);

    expect(data.branchName).toBe("feature/session-polish");
    expect(data.checkedOut).toBe(true);
  });

  it("generates a commit message preview from git context and active session", async () => {
    const activeSession = expectToolSuccess(await createSessionTool.execute(
      {
        title: "Refine branch workflow",
        setActive: true,
      },
      createDependencies({
        executionMode: "normal",
      }),
    ));
    const mockGit: Partial<GitService> = {
      async getStatusSummary() {
        return {
          isGitRepository: true,
          currentBranch: "feature/session-polish",
          ahead: 0,
          behind: 0,
          stagedFiles: ["src/tools/create-branch.ts", "tests/tools.test.ts"],
          modifiedFiles: [],
          untrackedFiles: [],
        };
      },
      async getDiffSummary() {
        return {
          isGitRepository: true,
          changedFiles: [
            {
              path: "src/tools/create-branch.ts",
              changeType: "added" as const,
              additions: 30,
              deletions: 0,
            },
            {
              path: "tests/tools.test.ts",
              changeType: "modified" as const,
              additions: 20,
              deletions: 4,
            },
          ],
          totals: {
            files: 2,
            additions: 50,
            deletions: 4,
          },
          summary: "2 changed files, 50 additions, 4 deletions.",
        };
      },
    };

    const result = await generateCommitMessagePreviewTool.execute(
      {},
      createDependencies({
        git: mockGit,
      }),
    );
    const data = expectToolSuccess(result);

    expect(data.sessionId).toBe(activeSession.sessionId);
    expect(data.suggestedMessage).toContain("refine branch workflow");
    expect(data.filesConsidered).toContain("src/tools/create-branch.ts");
  });

  it("blocks commit_changes in safe mode", async () => {
    const result = await executeToolPipeline(
      commitChangesTool,
      {
        commitMessage: "chore(git): add branch tooling",
        allowEmpty: false,
        dryRun: true,
      },
      createDependencies(),
    );

    expect(result.isError).toBe(true);
  });

  it("blocks commit_changes apply without approval", async () => {
    const mockGit: Partial<GitService> = {
      async getStatusSummary() {
        return {
          isGitRepository: true,
          currentBranch: "feature/session-polish",
          ahead: 0,
          behind: 0,
          stagedFiles: ["src/tools/create-branch.ts"],
          modifiedFiles: [],
          untrackedFiles: [],
        };
      },
    };

    const previewResult = await commitChangesTool.execute(
      {
        commitMessage: "chore(git): add branch tooling",
        allowEmpty: false,
        dryRun: true,
      },
      createDependencies({
        executionMode: "normal",
        git: mockGit,
      }),
    );
    const preview = expectToolSuccess(previewResult);

    const result = await executeToolPipeline(
      commitChangesTool,
      {
        commitMessage: "chore(git): add branch tooling",
        allowEmpty: false,
        proposalId: preview.proposalId ?? undefined,
        dryRun: false,
      },
      createDependencies({
        executionMode: "trusted",
        git: mockGit,
      }),
    );

    expect(result.isError).toBe(true);
  });

  it("creates a commit after proposal approval in trusted mode", async () => {
    const mockGit: Partial<GitService> = {
      async getStatusSummary() {
        return {
          isGitRepository: true,
          currentBranch: "feature/session-polish",
          ahead: 0,
          behind: 0,
          stagedFiles: ["src/tools/create-branch.ts"],
          modifiedFiles: [],
          untrackedFiles: [],
        };
      },
      async createCommit(commitMessage) {
        return {
          commitSha: "abc123def456",
          branch: "feature/session-polish",
          summary: `[feature/session-polish abc123d] ${commitMessage}`,
        };
      },
    };
    const trustedDependencies = createDependencies({
      executionMode: "trusted",
      git: mockGit,
    });

    const previewResult = await commitChangesTool.execute(
      {
        commitMessage: "chore(git): add branch tooling",
        allowEmpty: false,
        dryRun: true,
      },
      trustedDependencies,
    );
    const preview = expectToolSuccess(previewResult);

    await approveProposalTool.execute(
      {
        proposalId: preview.proposalId ?? "",
      },
      trustedDependencies,
    );

    const commitResult = await commitChangesTool.execute(
      {
        commitMessage: "chore(git): add branch tooling",
        allowEmpty: false,
        proposalId: preview.proposalId ?? undefined,
        dryRun: false,
      },
      trustedDependencies,
    );
    const committed = expectToolSuccess(commitResult);

    expect(committed.applied).toBe(true);
    expect(committed.commitSha).toBe("abc123def456");
    expect(committed.proposalStatus).toBe("applied");
  });

  it("blocks run_tests in safe mode", async () => {
    const result = await executeToolPipeline(runTestsTool, undefined, createDependencies());
    expect(result.isError).toBe(true);
  });

  it("accepts empty input schemas from undefined and empty object", () => {
    expect(emptyInputSchema.parse(undefined)).toEqual({});
    expect(emptyInputSchema.parse({})).toEqual({});
    expect(runTestsInputSchema.parse(undefined)).toEqual({});
    expect(runTestsInputSchema.parse({})).toEqual({});
    expect(runLinterInputSchema.parse(undefined)).toEqual({});
    expect(runLinterInputSchema.parse({})).toEqual({});
    expect(generateCommitMessagePreviewInputSchema.parse(undefined)).toEqual({});
    expect(generateCommitMessagePreviewInputSchema.parse({})).toEqual({});
  });

  it("runs tests in normal mode using a controlled command", async () => {
    const mockProcess: Pick<ProcessService, "runApprovedCommand"> = {
      async runApprovedCommand(request) {
        return {
          command: [request.command, ...request.args],
          exitCode: 0,
          stdout: "tests passed",
          stderr: "",
          timedOut: false,
          truncated: false,
        };
      },
    };

    const result = await runTestsTool.execute(
      {},
      createDependencies({
        executionMode: "normal",
        process: mockProcess,
      }),
    );

    const data = expectToolSuccess(result);
    expect(data.command).toEqual(["npm", "run", "test"]);
  });

  it("returns a clear error when lint script is missing", async () => {
    await writeFile(
      join(workspaceRoot, "package.json"),
      JSON.stringify(
        {
          name: "example-app",
          scripts: {
            test: "vitest run",
          },
        },
        null,
        2,
      ),
    );

    const result = await executeToolPipeline(
      runLinterTool,
      undefined,
      createDependencies({
        executionMode: "normal",
      }),
    );

    expect(result.isError).toBe(true);
  });

  it("marks timeout in the process runner", async () => {
    const timeoutRunner = new ProcessService(workspaceRoot);
    const timeoutResult = await timeoutRunner.runApprovedCommand(
      {
        command: "node",
        args: ["-e", "setTimeout(() => console.log('late'), 1000)"],
      },
      {
        timeoutMs: 50,
        maxStdoutBytes: 64,
        maxStderrBytes: 64,
      },
    );

    expect(timeoutResult.timedOut).toBe(true);
  });

  it("does not accept arbitrary command input for run_tests", () => {
    const parsed = runTestsTool.inputSchema.safeParse({
      command: "rm -rf /",
    });

    expect(parsed.success).toBe(false);
  });

  it("propagates truncation from the controlled process runner", async () => {
    const mockProcess: Pick<ProcessService, "runApprovedCommand"> = {
      async runApprovedCommand(request) {
        return {
          command: [request.command, ...request.args],
          exitCode: 0,
          stdout: "x".repeat(32),
          stderr: "",
          timedOut: false,
          truncated: true,
        };
      },
    };

    const result = await runTestsTool.execute(
      {},
      createDependencies({
        executionMode: "normal",
        process: mockProcess,
      }),
    );

    const data = expectToolSuccess(result);
    expect(data.truncated).toBe(true);
  });

  it("dryRun generates proposalId for write_file_patch", async () => {
    const result = await writeFilePatchTool.execute(
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        dryRun: true,
      },
      createDependencies(),
    );

    const data = expectToolSuccess(result);
    expect(data.proposalId).toBeTruthy();
    expect(data.proposalStatus).toBe("pending");
    expect(data.applied).toBe(false);
  });

  it("associates a proposal with a sessionId", async () => {
    const session = expectToolSuccess(await createSessionTool.execute(
      {
        title: "Proposal session",
        setActive: false,
      },
      createDependencies({
        executionMode: "normal",
      }),
    ));

    const result = await writeFilePatchTool.execute(
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        sessionId: session.sessionId,
        dryRun: true,
      },
      createDependencies(),
    );

    const data = expectToolSuccess(result);
    expect(proposalStore.getProposal(data.proposalId ?? "")?.sessionId).toBe(session.sessionId);
  });

  it("approve_proposal works for a pending proposal", async () => {
    const previewResult = await writeFilePatchTool.execute(
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        dryRun: true,
      },
      createDependencies({
        executionMode: "trusted",
      }),
    );
    const preview = expectToolSuccess(previewResult);

    const approveResult = await approveProposalTool.execute(
      {
        proposalId: preview.proposalId ?? "",
      },
      createDependencies({
        executionMode: "trusted",
      }),
    );

    const approved = expectToolSuccess(approveResult);
    expect(approved.status).toBe("approved");
    expect(approved.proposalId).toBe(preview.proposalId);
  });

  it("lists pending proposals in summarized form", async () => {
    const previewResult = await writeFilePatchTool.execute(
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        dryRun: true,
      },
      createDependencies({
        executionMode: "trusted",
      }),
    );
    const preview = expectToolSuccess(previewResult);

    const result = await listPendingProposalsTool.execute(
      {
        status: "pending",
        limit: 10,
      },
      createDependencies(),
    );
    const data = expectToolSuccess(result);

    expect(data.proposals.some((proposal) => proposal.proposalId === preview.proposalId)).toBe(true);
  });

  it("apply is blocked without proposalId", async () => {
    const result = await executeToolPipeline(
      writeFilePatchTool,
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        dryRun: false,
      },
      createDependencies({
        executionMode: "trusted",
      }),
    );

    expect(result.isError).toBe(true);
  });

  it("apply is blocked with a pending proposal", async () => {
    const previewResult = await writeFilePatchTool.execute(
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        dryRun: true,
      },
      createDependencies({
        executionMode: "trusted",
      }),
    );
    const preview = expectToolSuccess(previewResult);

    const result = await executeToolPipeline(
      writeFilePatchTool,
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        proposalId: preview.proposalId ?? undefined,
        dryRun: false,
      },
      createDependencies({
        executionMode: "trusted",
      }),
    );

    expect(result.isError).toBe(true);
  });

  it("apply is allowed with an approved proposal in trusted mode", async () => {
    const trustedDependencies = createDependencies({
      executionMode: "trusted",
    });
    const previewResult = await writeFilePatchTool.execute(
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        dryRun: true,
      },
      trustedDependencies,
    );
    const preview = expectToolSuccess(previewResult);

    await approveProposalTool.execute(
      {
        proposalId: preview.proposalId ?? "",
      },
      trustedDependencies,
    );

    const applyResult = await writeFilePatchTool.execute(
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        proposalId: preview.proposalId ?? undefined,
        dryRun: false,
      },
      trustedDependencies,
    );

    const applied = expectToolSuccess(applyResult);
    expect(applied.applied).toBe(true);
    expect(applied.proposalStatus).toBe("applied");

    const file = await fileSystem.readWorkspaceTextFile("src/index.ts", {
      maxBytes: config.maxReadFileBytes,
    });
    expect(file.content).toContain("goodbye world");
  });

  it("proposal expires and cannot be approved", async () => {
    let now = Date.now();
    const expiringStore = new InMemoryProposalStore(() => now);
    const trustedDependencies = createDependencies({
      executionMode: "trusted",
      proposalStore: expiringStore,
      proposalTtlMs: 10,
    });

    const previewResult = await writeFilePatchTool.execute(
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        dryRun: true,
      },
      trustedDependencies,
    );
    const preview = expectToolSuccess(previewResult);
    now += 50;

    const result = await executeToolPipeline(
      approveProposalTool,
      {
        proposalId: preview.proposalId ?? "",
      },
      trustedDependencies,
    );

    expect(result.isError).toBe(true);
  });

  it("apply is blocked when the approved proposal does not match the operation", async () => {
    const trustedDependencies = createDependencies({
      executionMode: "trusted",
    });
    const previewResult = await writeFilePatchTool.execute(
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        dryRun: true,
      },
      trustedDependencies,
    );
    const preview = expectToolSuccess(previewResult);

    await approveProposalTool.execute(
      {
        proposalId: preview.proposalId ?? "",
      },
      trustedDependencies,
    );

    const result = await executeToolPipeline(
      writeFilePatchTool,
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "other value",
        proposalId: preview.proposalId ?? undefined,
        dryRun: false,
      },
      trustedDependencies,
    );

    expect(result.isError).toBe(true);
  });

  it("audits pipeline execution through the logger", async () => {
    const events: Array<{ level: string; message: string; context: Record<string, unknown> | undefined }> = [];
    const logger: Logger = {
      debug(message, context) {
        events.push({ level: "debug", message, context });
      },
      info(message, context) {
        events.push({ level: "info", message, context });
      },
      warn(message, context) {
        events.push({ level: "warn", message, context });
      },
      error(message, context) {
        events.push({ level: "error", message, context });
      },
    };

    await executeToolPipeline(
      readFileTool,
      { path: "src/index.ts" },
      createDependencies({
        logger,
      }),
    );

    const auditEvent = events.find((event) => event.message === "Tool invocation audited");

    expect(auditEvent).toBeDefined();
    expect(auditEvent?.context?.toolName).toBe("read_file");
  });

  it("reads a summarized state snapshot", async () => {
    await createSessionTool.execute(
      {
        title: "Snapshot session",
        setActive: true,
      },
      createDependencies({
        executionMode: "normal",
      }),
    );
    await saveArtifactTool.execute(
      {
        kind: "note",
        title: "Snapshot artifact",
        content: "content",
      },
      createDependencies({
        executionMode: "normal",
      }),
    );
    await writeFilePatchTool.execute(
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        dryRun: true,
      },
      createDependencies(),
    );

    const result = await readStateSnapshotTool.execute({}, createDependencies());
    const data = expectToolSuccess(result);

    expect(data.activeSession?.title).toBe("Snapshot session");
    expect(data.artifactCount).toBe(1);
    expect(data.proposalCounts.pending).toBe(1);
  });

  it("records trace context for proposal-driven operations", async () => {
    const session = expectToolSuccess(await createSessionTool.execute(
      {
        title: "Trace session",
        setActive: false,
      },
      createDependencies({
        executionMode: "normal",
      }),
    ));

    const previewResult = await executeToolPipeline(
      writeFilePatchTool,
      {
        path: "src/index.ts",
        findText: "hello world",
        replaceWith: "goodbye world",
        sessionId: session.sessionId,
        dryRun: true,
      },
      createDependencies(),
    );
    expect(previewResult.isError).toBeUndefined();

    const writeFilePatchTrace = traceStore.listTraces({
      toolName: "write_file_patch",
      outcome: "success",
    }).find((trace) => trace.sessionId === session.sessionId);

    expect(writeFilePatchTrace?.sessionId).toBe(session.sessionId);
    expect(writeFilePatchTrace?.proposalId).toBeUndefined();
    expect(proposalStore.listProposals({ status: "pending", limit: 10 }).length).toBeGreaterThan(0);
  });
});
