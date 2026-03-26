import { execFile as execFileCallback } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import process from "node:process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";

const execFile = promisify(execFileCallback);

type ExecutionMode = "safe" | "normal" | "trusted";
type ModeSelection = ExecutionMode | "all";
type ToolArguments = Record<string, unknown> | undefined;

interface SuccessEnvelope<TData = Record<string, unknown>> {
  ok: true;
  data: TData;
  meta?: Record<string, unknown>;
}

interface ErrorEnvelope {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  meta?: Record<string, unknown>;
}

function asSuccessEnvelope(value: unknown): SuccessEnvelope | null {
  if (!isRecord(value) || value.ok !== true || !("data" in value)) {
    return null;
  }

  return value as unknown as SuccessEnvelope;
}

function asErrorEnvelope(value: unknown): ErrorEnvelope | null {
  if (!isRecord(value) || value.ok !== false || !("error" in value) || !isRecord(value.error)) {
    return null;
  }

  return value as unknown as ErrorEnvelope;
}

interface SmokeContext {
  mode: ExecutionMode;
  workspaceRoot: string;
  client: Client;
  toolNames: Set<string>;
  stderrLines: string[];
  state: {
    activeSessionId?: string;
    secondarySessionId?: string;
    artifactId?: string;
    writeProposalId?: string;
    commitProposalId?: string;
  };
}

interface SmokeCheck {
  name: string;
  run(context: SmokeContext): Promise<void>;
}

class SmokeError extends Error {}

function withTimeout<T>(promise: Promise<T>, label: string, timeoutMs = 10_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new SmokeError(`${label} timed out after ${timeoutMs}ms.`));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function assertCondition(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new SmokeError(message);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseModeSelection(argvValue: string | undefined): ModeSelection {
  if (!argvValue || argvValue === "all") {
    return "all";
  }

  if (argvValue === "safe" || argvValue === "normal" || argvValue === "trusted") {
    return argvValue;
  }

  throw new SmokeError(`Unsupported mode "${argvValue}". Use safe, normal, trusted or all.`);
}

function getProjectRoot(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [resolve(currentDir, ".."), resolve(currentDir, "..", "..")];

  for (const candidate of candidates) {
    if (existsSync(resolve(candidate, "package.json")) && existsSync(resolve(candidate, "src"))) {
      return candidate;
    }
  }

  throw new SmokeError("Unable to resolve project root for smoke runner.");
}

function getServerEntryPath(projectRoot: string): string {
  const serverEntryPath = resolve(projectRoot, "dist", "src", "server", "main.js");

  if (!existsSync(serverEntryPath)) {
    throw new SmokeError(`Built server not found at ${serverEntryPath}. Run npm run build first.`);
  }

  return serverEntryPath;
}

async function writeJsonFile(path: string, value: unknown): Promise<void> {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function createWorkspaceFixture(mode: ExecutionMode): Promise<string> {
  const workspaceRoot = await mkdtemp(resolve(tmpdir(), `mcp-dev-core-smoke-${mode}-`));

  await mkdir(resolve(workspaceRoot, "src"), { recursive: true });
  await writeJsonFile(resolve(workspaceRoot, "package.json"), {
    name: `mcp-smoke-${mode}`,
    version: "1.0.0",
    private: true,
    scripts: {
      lint: "node -e \"process.stdout.write('lint ok\\n')\"",
      test: "node -e \"process.stdout.write('test ok\\n')\"",
    },
  });
  await writeJsonFile(resolve(workspaceRoot, "package-lock.json"), {
    name: `mcp-smoke-${mode}`,
    lockfileVersion: 3,
    requires: true,
    packages: {},
  });
  await writeJsonFile(resolve(workspaceRoot, "tsconfig.json"), {
    compilerOptions: {
      target: "ES2022",
      module: "NodeNext",
      moduleResolution: "NodeNext",
    },
  });
  await writeFile(
    resolve(workspaceRoot, "README.md"),
    [
      "# Smoke Fixture",
      "",
      `Mode: ${mode}`,
      "",
      "This file is used by MCP smoke tests.",
      "",
    ].join("\n"),
    "utf8",
  );
  await writeFile(
    resolve(workspaceRoot, "src", "index.ts"),
    [
      'export const value = "before";',
      'export const searchTarget = "SMOKE_QUERY_TARGET";',
      "",
      "export function greet(name: string): string {",
      '  return `Hello, ${name}`;',
      "}",
      "",
    ].join("\n"),
    "utf8",
  );

  await execFile("git", ["init"], { cwd: workspaceRoot });
  await execFile("git", ["config", "user.name", "mcp-smoke"], { cwd: workspaceRoot });
  await execFile("git", ["config", "user.email", "smoke@example.com"], { cwd: workspaceRoot });
  await execFile("git", ["add", "."], { cwd: workspaceRoot });
  await execFile("git", ["commit", "-m", "chore: initial smoke fixture"], { cwd: workspaceRoot });

  await writeFile(
    resolve(workspaceRoot, "notes.txt"),
    "Untracked notes for smoke tests.\n",
    "utf8",
  );
  await writeFile(
    resolve(workspaceRoot, "src", "index.ts"),
    [
      'export const value = "before";',
      'export const searchTarget = "SMOKE_QUERY_TARGET";',
      "",
      "export function greet(name: string): string {",
      '  return `Hello, ${name}`;',
      "}",
      "",
      "export const unstagedChange = true;",
      "",
    ].join("\n"),
    "utf8",
  );

  if (mode === "trusted") {
    await writeFile(
      resolve(workspaceRoot, "README.md"),
      [
        "# Smoke Fixture",
        "",
        "Mode: trusted",
        "",
        "This file is used by MCP smoke tests.",
        "",
        "Trusted mode includes a staged change for commit preview.",
        "",
      ].join("\n"),
      "utf8",
    );
    await execFile("git", ["add", "README.md"], { cwd: workspaceRoot });
  }

  return workspaceRoot;
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

function formatStderr(stderrLines: string[]): string {
  if (stderrLines.length === 0) {
    return "no stderr output";
  }

  return stderrLines.slice(-8).join("\n");
}

async function startClient(mode: ExecutionMode, workspaceRoot: string): Promise<SmokeContext> {
  const projectRoot = getProjectRoot();
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [getServerEntryPath(projectRoot)],
    cwd: projectRoot,
    env: {
      ...process.env,
      LOG_LEVEL: "error",
      MCP_EXECUTION_MODE: mode,
      MCP_WORKSPACE_ROOT: workspaceRoot,
      MCP_PERSISTENCE_ENABLED: "false",
      MCP_STATE_DIR: ".mcp-dev-core/state",
    },
    stderr: "pipe",
  });
  const stderrLines: string[] = [];
  transport.stderr?.on("data", (chunk: Buffer | string) => {
    const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");

    stderrLines.push(
      ...text
        .split(/\r?\n/u)
        .map((line) => line.trim())
        .filter((line) => line.length > 0),
    );

    if (stderrLines.length > 200) {
      stderrLines.splice(0, stderrLines.length - 200);
    }
  });

  const client = new Client(
    {
      name: "mcp-dev-core-smoke",
      version: "0.1.0",
    },
    {
      capabilities: {},
    },
  );

  try {
    await withTimeout(client.connect(transport), `connect(${mode})`);
    const tools = await withTimeout(client.listTools(), `listTools(${mode})`);

    return {
      mode,
      workspaceRoot,
      client,
      toolNames: new Set(tools.tools.map((tool) => tool.name)),
      stderrLines,
      state: {},
    };
  } catch (error) {
    await client.close().catch(() => undefined);
    throw new SmokeError(
      `Failed to connect MCP client in ${mode}: ${describeError(error)}\nServer stderr tail:\n${formatStderr(stderrLines)}`,
    );
  }
}

async function closeContext(context: SmokeContext): Promise<void> {
  await context.client.close();
}

async function callTool(
  context: SmokeContext,
  toolName: string,
  args?: ToolArguments,
): Promise<SuccessEnvelope> {
  const result = await withTimeout(
    context.client.callTool(args === undefined ? { name: toolName } : { name: toolName, arguments: args }),
    `callTool(${toolName})`,
  );

  if (result.isError) {
    const structuredContent = asErrorEnvelope(result.structuredContent);
    const errorCode = structuredContent ? structuredContent.error.code : "UNKNOWN_ERROR";
    const errorMessage =
      structuredContent
        ? structuredContent.error.message
        : "Tool returned an error response without a structured error payload.";
    throw new SmokeError(`${toolName} failed with ${errorCode}: ${errorMessage}`);
  }

  const structuredContent = asSuccessEnvelope(result.structuredContent);
  assertCondition(structuredContent, `${toolName} did not return a valid success envelope.`);

  return structuredContent;
}

async function rawCallTool(
  context: SmokeContext,
  toolName: string,
  args?: ToolArguments,
): Promise<unknown> {
  return withTimeout(
    context.client.request(
      {
        method: "tools/call",
        params: args === undefined ? { name: toolName } : { name: toolName, arguments: args },
      },
      CallToolResultSchema,
    ),
    `rawCallTool(${toolName})`,
  );
}

async function expectToolErrorCode(
  context: SmokeContext,
  toolName: string,
  expectedCode: string,
  args?: ToolArguments,
): Promise<void> {
  const result = await rawCallTool(context, toolName, args);
  assertCondition(isRecord(result), `${toolName} raw result should be an object.`);
  assertCondition(result.isError === true, `${toolName} should return isError=true.`);
  const errorEnvelope = asErrorEnvelope(result.structuredContent);
  assertCondition(errorEnvelope, `${toolName} should return a structured error envelope.`);
  assertCondition(
    errorEnvelope.error.code === expectedCode,
    `${toolName} returned ${errorEnvelope.error.code} instead of ${expectedCode}.`,
  );
}

function requireTool(context: SmokeContext, toolName: string): void {
  assertCondition(context.toolNames.has(toolName), `Tool ${toolName} is not listed by tools/list.`);
}

async function readWorkspaceFile(workspaceRoot: string, relativePath: string): Promise<string> {
  return readFile(resolve(workspaceRoot, relativePath), "utf8");
}

const safeChecks: SmokeCheck[] = [
  {
    name: "tools/list incluye el set minimo",
    async run(context) {
      for (const toolName of [
        "health_check",
        "read_project_overview",
        "list_directory",
        "read_file",
        "read_multiple_files",
        "search_codebase",
        "git_status",
        "git_diff_summary",
        "list_recent_audit_events",
        "read_metrics_summary",
        "list_recent_traces",
        "read_system_status",
        "read_state_snapshot",
      ]) {
        requireTool(context, toolName);
      }
    },
  },
  {
    name: "health_check responde",
    async run(context) {
      const result = await callTool(context, "health_check", {
        includeTimestamp: false,
      });

      const data = result.data as Record<string, unknown>;
      assertCondition(typeof data.server === "string", "health_check should return server.");
      assertCondition(typeof data.version === "string", "health_check should return version.");
    },
  },
  {
    name: "read_project_overview responde",
    async run(context) {
      const result = await callTool(context, "read_project_overview", {});
      const data = result.data as Record<string, unknown>;
      assertCondition(data.hasPackageJson === true, "read_project_overview should detect package.json.");
      assertCondition(data.hasReadme === true, "read_project_overview should detect README.");
    },
  },
  {
    name: "list_directory responde",
    async run(context) {
      const result = await callTool(context, "list_directory", {
        path: "src",
      });
      const data = result.data as { entries?: Array<{ relativePath?: string }> };
      assertCondition(Array.isArray(data.entries), "list_directory should return entries.");
      assertCondition(
        data.entries.some((entry) => entry.relativePath === "src/index.ts"),
        "list_directory should include src/index.ts.",
      );
    },
  },
  {
    name: "read_file responde",
    async run(context) {
      const result = await callTool(context, "read_file", {
        path: "README.md",
      });
      const data = result.data as { content?: string };
      assertCondition(
        typeof data.content === "string" && data.content.includes("Smoke Fixture"),
        "read_file should return README.md content.",
      );
    },
  },
  {
    name: "read_multiple_files responde",
    async run(context) {
      const result = await callTool(context, "read_multiple_files", {
        paths: ["README.md", "src/index.ts"],
      });
      const data = result.data as { files?: Array<{ path?: string }>; errors?: unknown[] };
      assertCondition(Array.isArray(data.files), "read_multiple_files should return files.");
      assertCondition(data.files.length === 2, "read_multiple_files should return two files.");
      assertCondition(Array.isArray(data.errors) && data.errors.length === 0, "read_multiple_files should not return errors.");
    },
  },
  {
    name: "search_codebase responde",
    async run(context) {
      const result = await callTool(context, "search_codebase", {
        query: "SMOKE_QUERY_TARGET",
        maxResults: 5,
      });
      const data = result.data as { matches?: Array<{ path?: string; snippet?: string }> };
      assertCondition(Array.isArray(data.matches), "search_codebase should return matches.");
      assertCondition(
        data.matches.some((match) => match.path === "src/index.ts" && match.snippet?.includes("SMOKE_QUERY_TARGET")),
        "search_codebase should find the smoke query in src/index.ts.",
      );
    },
  },
  {
    name: "git_status responde",
    async run(context) {
      const result = await callTool(context, "git_status");
      const data = result.data as { isGitRepository?: boolean; modifiedFiles?: string[]; untrackedFiles?: string[] };
      assertCondition(data.isGitRepository === true, "git_status should detect a git repository.");
      assertCondition(data.modifiedFiles?.includes("src/index.ts"), "git_status should include src/index.ts as modified.");
      assertCondition(data.untrackedFiles?.includes("notes.txt"), "git_status should include notes.txt as untracked.");
    },
  },
  {
    name: "git_diff_summary responde",
    async run(context) {
      const result = await callTool(context, "git_diff_summary");
      const data = result.data as { isGitRepository?: boolean; changedFiles?: Array<{ path?: string }> };
      assertCondition(data.isGitRepository === true, "git_diff_summary should detect a git repository.");
      assertCondition(
        data.changedFiles?.some((file) => file.path === "src/index.ts"),
        "git_diff_summary should include src/index.ts.",
      );
    },
  },
  {
    name: "read_system_status responde",
    async run(context) {
      const result = await callTool(context, "read_system_status", {});
      const data = result.data as Record<string, unknown>;
      assertCondition(data.executionMode === "safe", "read_system_status should report safe mode.");
      assertCondition(data.workspaceRoot === context.workspaceRoot, "read_system_status should report workspaceRoot.");
    },
  },
  {
    name: "read_state_snapshot responde",
    async run(context) {
      const result = await callTool(context, "read_state_snapshot", {});
      const data = result.data as Record<string, unknown>;
      assertCondition(typeof data.artifactCount === "number", "read_state_snapshot should include artifactCount.");
      assertCondition(typeof data.sessionCount === "number", "read_state_snapshot should include sessionCount.");
    },
  },
  {
    name: "list_recent_audit_events responde",
    async run(context) {
      const result = await callTool(context, "list_recent_audit_events", {
        limit: 5,
        outcome: "success",
      });
      const data = result.data as { events?: Array<{ toolName?: string }> };
      assertCondition(Array.isArray(data.events), "list_recent_audit_events should return events.");
      assertCondition(
        data.events.length > 0 && data.events.length <= 5,
        "list_recent_audit_events should respect the limit.",
      );
    },
  },
  {
    name: "read_metrics_summary responde",
    async run(context) {
      const result = await callTool(context, "read_metrics_summary", {});
      const data = result.data as { totalInvocations?: number; topTools?: Array<{ toolName?: string }> };
      assertCondition(
        typeof data.totalInvocations === "number" && data.totalInvocations > 0,
        "read_metrics_summary should report invocations.",
      );
      assertCondition(Array.isArray(data.topTools), "read_metrics_summary should return topTools.");
    },
  },
  {
    name: "list_recent_traces responde",
    async run(context) {
      const result = await callTool(context, "list_recent_traces", {
        limit: 5,
        outcome: "success",
      });
      const data = result.data as { traces?: Array<{ toolName?: string }> };
      assertCondition(Array.isArray(data.traces), "list_recent_traces should return traces.");
      assertCondition(data.traces.length > 0 && data.traces.length <= 5, "list_recent_traces should respect the limit.");
    },
  },
  {
    name: "safe bloquea run_tests",
    async run(context) {
      await expectToolErrorCode(context, "run_tests", "SECURITY_POLICY_BLOCKED");
    },
  },
  {
    name: "safe bloquea run_linter",
    async run(context) {
      await expectToolErrorCode(context, "run_linter", "SECURITY_POLICY_BLOCKED");
    },
  },
  {
    name: "safe bloquea create_branch",
    async run(context) {
      await expectToolErrorCode(context, "create_branch", "SECURITY_POLICY_BLOCKED", {
        branchName: "smoke/safe-blocked",
        checkout: true,
      });
    },
  },
  {
    name: "safe bloquea save_artifact",
    async run(context) {
      await expectToolErrorCode(context, "save_artifact", "SECURITY_POLICY_BLOCKED", {
        kind: "note",
        title: "Blocked artifact",
        content: "Should not be created in safe mode",
      });
    },
  },
  {
    name: "safe bloquea write_file_patch apply",
    async run(context) {
      await expectToolErrorCode(context, "write_file_patch", "SECURITY_POLICY_BLOCKED", {
        path: "src/index.ts",
        findText: 'export const value = "before";',
        replaceWith: 'export const value = "after";',
        dryRun: false,
      });
    },
  },
];

const normalChecks: SmokeCheck[] = [
  {
    name: "tools/list incluye el set minimo",
    async run(context) {
      for (const toolName of [
        "create_session",
        "list_sessions",
        "read_session",
        "set_active_session",
        "save_artifact",
        "list_artifacts",
        "read_artifact",
        "run_linter",
        "run_tests",
        "create_branch",
      ]) {
        requireTool(context, toolName);
      }
    },
  },
  {
    name: "create_session responde",
    async run(context) {
      const result = await callTool(context, "create_session", {
        title: "Smoke normal session",
        goal: "Validate normal-mode MCP tools",
        setActive: true,
      });
      const data = result.data as Record<string, unknown>;
      assertCondition(typeof data.sessionId === "string", "create_session should return sessionId.");
      assertCondition(data.status === "active", "create_session should activate the session.");
      context.state.activeSessionId = data.sessionId as string;
    },
  },
  {
    name: "list_sessions responde",
    async run(context) {
      const secondSession = await callTool(context, "create_session", {
        title: "Secondary smoke session",
        setActive: false,
      });
      const secondData = secondSession.data as Record<string, unknown>;
      assertCondition(typeof secondData.sessionId === "string", "Secondary session should return sessionId.");
      context.state.secondarySessionId = secondData.sessionId as string;

      const result = await callTool(context, "list_sessions", {
        limit: 10,
      });
      const data = result.data as { sessions?: Array<{ sessionId?: string }>; activeSessionId?: string | null };
      assertCondition(Array.isArray(data.sessions) && data.sessions.length >= 2, "list_sessions should return the created sessions.");
      assertCondition(data.activeSessionId === context.state.activeSessionId, "list_sessions should report the active session.");
    },
  },
  {
    name: "read_session responde",
    async run(context) {
      assertCondition(context.state.activeSessionId, "Active session should exist before read_session.");
      const result = await callTool(context, "read_session", {
        sessionId: context.state.activeSessionId,
      });
      const data = result.data as Record<string, unknown>;
      assertCondition(data.sessionId === context.state.activeSessionId, "read_session should return the requested session.");
    },
  },
  {
    name: "set_active_session responde",
    async run(context) {
      assertCondition(context.state.secondarySessionId, "Secondary session should exist before set_active_session.");
      const result = await callTool(context, "set_active_session", {
        sessionId: context.state.secondarySessionId,
      });
      const data = result.data as Record<string, unknown>;
      assertCondition(data.sessionId === context.state.secondarySessionId, "set_active_session should return the new active session.");
      assertCondition(data.status === "active", "set_active_session should set active status.");
      context.state.activeSessionId = context.state.secondarySessionId;
    },
  },
  {
    name: "save_artifact responde",
    async run(context) {
      const sessionId = context.state.activeSessionId;
      assertCondition(typeof sessionId === "string", "Session id must be present for save_artifact.");

      const result = await callTool(context, "save_artifact", {
        kind: "note",
        title: "Smoke artifact",
        content: "Artifact created by smoke test",
        sessionId,
        tags: ["smoke", "normal"],
      });
      const data = result.data as { artifact?: { artifactId?: string; sessionId?: string } };
      assertCondition(typeof data.artifact?.artifactId === "string", "save_artifact should return artifactId.");
      assertCondition(data.artifact?.sessionId === sessionId, "save_artifact should preserve sessionId.");
      context.state.artifactId = data.artifact.artifactId;
    },
  },
  {
    name: "list_artifacts responde",
    async run(context) {
      const result = await callTool(context, "list_artifacts", {
        tag: "smoke",
        limit: 10,
      });
      const data = result.data as { artifacts?: Array<{ artifactId?: string }> };
      assertCondition(Array.isArray(data.artifacts) && data.artifacts.length > 0, "list_artifacts should return artifacts.");
      assertCondition(
        data.artifacts.some((artifact) => artifact.artifactId === context.state.artifactId),
        "list_artifacts should include the created artifact.",
      );
    },
  },
  {
    name: "read_artifact responde",
    async run(context) {
      assertCondition(context.state.artifactId, "Artifact id should exist before read_artifact.");
      const result = await callTool(context, "read_artifact", {
        artifactId: context.state.artifactId,
      });
      const data = result.data as Record<string, unknown>;
      assertCondition(data.artifactId === context.state.artifactId, "read_artifact should return the requested artifact.");
    },
  },
  {
    name: "run_linter responde",
    async run(context) {
      const result = await callTool(context, "run_linter");
      const data = result.data as Record<string, unknown>;
      assertCondition(Array.isArray(data.command), "run_linter should return command.");
      assertCondition(data.exitCode === 0, "run_linter should exit with code 0.");
      assertCondition(data.timedOut === false, "run_linter should not time out.");
    },
  },
  {
    name: "run_tests responde",
    async run(context) {
      const result = await callTool(context, "run_tests");
      const data = result.data as Record<string, unknown>;
      assertCondition(Array.isArray(data.command), "run_tests should return command.");
      assertCondition(data.exitCode === 0, "run_tests should exit with code 0.");
      assertCondition(data.timedOut === false, "run_tests should not time out.");
    },
  },
  {
    name: "create_branch responde",
    async run(context) {
      const branchName = `smoke/normal-${Date.now()}`;
      const result = await callTool(context, "create_branch", {
        branchName,
        checkout: true,
      });
      const data = result.data as Record<string, unknown>;
      assertCondition(data.branchName === branchName, "create_branch should echo branchName.");
      assertCondition(data.currentBranch === branchName, "create_branch should checkout the branch.");
    },
  },
  {
    name: "normal bloquea commit_changes apply",
    async run(context) {
      await expectToolErrorCode(context, "commit_changes", "SECURITY_POLICY_BLOCKED", {
        commitMessage: "chore: blocked apply in normal",
        dryRun: false,
      });
    },
  },
  {
    name: "normal bloquea write_file_patch apply",
    async run(context) {
      await expectToolErrorCode(context, "write_file_patch", "SECURITY_POLICY_BLOCKED", {
        path: "src/index.ts",
        findText: 'export const value = "before";',
        replaceWith: 'export const value = "after";',
        dryRun: false,
      });
    },
  },
];

const trustedChecks: SmokeCheck[] = [
  {
    name: "tools/list incluye el set minimo",
    async run(context) {
      for (const toolName of [
        "write_file_patch",
        "commit_changes",
        "approve_proposal",
        "list_pending_proposals",
      ]) {
        requireTool(context, toolName);
      }
    },
  },
  {
    name: "write_file_patch dryRun responde y no escribe",
    async run(context) {
      const beforeContent = await readWorkspaceFile(context.workspaceRoot, "src/index.ts");
      const result = await callTool(context, "write_file_patch", {
        path: "src/index.ts",
        findText: 'export const value = "before";',
        replaceWith: 'export const value = "after";',
        expectedOccurrences: 1,
        dryRun: true,
      });
      const afterContent = await readWorkspaceFile(context.workspaceRoot, "src/index.ts");
      const data = result.data as Record<string, unknown>;
      assertCondition(typeof data.proposalId === "string", "write_file_patch dryRun should return proposalId.");
      assertCondition(data.applied === false, "write_file_patch dryRun should not apply changes.");
      assertCondition(beforeContent === afterContent, "write_file_patch dryRun should not modify the file.");
      context.state.writeProposalId = data.proposalId as string;
    },
  },
  {
    name: "commit_changes dryRun responde",
    async run(context) {
      const result = await callTool(context, "commit_changes", {
        commitMessage: "chore: trusted smoke preview",
        dryRun: true,
      });
      const data = result.data as Record<string, unknown>;
      assertCondition(typeof data.proposalId === "string", "commit_changes dryRun should return proposalId.");
      assertCondition(data.applied === false, "commit_changes dryRun should not create a commit.");
      assertCondition(Array.isArray(data.stagedFiles), "commit_changes should return stagedFiles.");
      assertCondition(
        (data.stagedFiles as unknown[]).includes("README.md"),
        "commit_changes dryRun should include the staged README.md change.",
      );
      context.state.commitProposalId = data.proposalId as string;
    },
  },
  {
    name: "list_pending_proposals responde",
    async run(context) {
      const result = await callTool(context, "list_pending_proposals", {
        limit: 10,
      });
      const data = result.data as { proposals?: Array<{ proposalId?: string; toolName?: string }> };
      assertCondition(Array.isArray(data.proposals) && data.proposals.length >= 2, "list_pending_proposals should return generated proposals.");
      assertCondition(
        data.proposals.some((proposal) => proposal.proposalId === context.state.writeProposalId),
        "list_pending_proposals should include the write_file_patch proposal.",
      );
      assertCondition(
        data.proposals.some((proposal) => proposal.proposalId === context.state.commitProposalId),
        "list_pending_proposals should include the commit_changes proposal.",
      );
    },
  },
  {
    name: "approve_proposal responde con proposal previa",
    async run(context) {
      const proposalId = context.state.writeProposalId;
      assertCondition(typeof proposalId === "string", "write_file_patch preview should return proposalId.");

      const result = await callTool(context, "approve_proposal", {
        proposalId,
      });
      const data = result.data as Record<string, unknown>;
      assertCondition(data.proposalId === proposalId, "approve_proposal should echo proposalId.");
      assertCondition(data.status === "approved", "approve_proposal should set approved status.");
    },
  },
  {
    name: "trusted bloquea apply sin approval",
    async run(context) {
      assertCondition(context.state.commitProposalId, "Commit proposal should exist before negative apply check.");
      await expectToolErrorCode(context, "commit_changes", "SECURITY_POLICY_BLOCKED", {
        commitMessage: "chore: trusted smoke preview",
        proposalId: context.state.commitProposalId,
        dryRun: false,
      });
    },
  },
];

function getChecks(mode: ExecutionMode): SmokeCheck[] {
  switch (mode) {
    case "safe":
      return safeChecks;
    case "normal":
      return normalChecks;
    case "trusted":
      return trustedChecks;
  }
}

async function runMode(mode: ExecutionMode): Promise<{ passed: number; failed: number }> {
  const workspaceRoot = await createWorkspaceFixture(mode);
  let context: SmokeContext | undefined;
  let passed = 0;
  let failed = 0;

  process.stdout.write(`\n== Mode ${mode} ==\n`);

  try {
    context = await startClient(mode, workspaceRoot);

    for (const check of getChecks(mode)) {
      try {
        await check.run(context);
        passed += 1;
        process.stdout.write(`[PASS] ${check.name}\n`);
      } catch (error) {
        failed += 1;
        process.stdout.write(`[FAIL] ${check.name}: ${describeError(error)}\n`);
      }
    }

    process.stdout.write(`Summary ${mode}: ${passed} passed, ${failed} failed\n`);

    if (failed > 0) {
      process.stdout.write(`Server stderr tail (${mode}):\n${formatStderr(context.stderrLines)}\n`);
    }
  } finally {
    if (context) {
      await closeContext(context);
    }

    await rm(workspaceRoot, { recursive: true, force: true });
  }

  return { passed, failed };
}

async function main(): Promise<void> {
  const selection = parseModeSelection(process.argv[2]);
  const modes: ExecutionMode[] =
    selection === "all" ? ["safe", "normal", "trusted"] : [selection];

  let totalPassed = 0;
  let totalFailed = 0;

  for (const mode of modes) {
    const result = await runMode(mode);
    totalPassed += result.passed;
    totalFailed += result.failed;
  }

  process.stdout.write(
    `\nOverall summary: ${totalPassed} passed, ${totalFailed} failed across ${modes.length} mode(s)\n`,
  );

  if (totalFailed > 0) {
    process.exitCode = 1;
  }
}

await main();
