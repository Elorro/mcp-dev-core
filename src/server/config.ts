import { resolve } from "node:path";

import { config as loadEnv } from "dotenv";
import { ZodError } from "zod";

import { configSchema } from "../schemas/config.js";
import type { AppConfig } from "../types/common.js";
import { ConfigurationError } from "../utils/errors.js";

loadEnv();

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  try {
    const parsed = configSchema.parse(env);

    return {
      serverName: parsed.MCP_SERVER_NAME,
      serverVersion: parsed.MCP_SERVER_VERSION,
      logLevel: parsed.LOG_LEVEL,
      executionMode: parsed.MCP_EXECUTION_MODE,
      workspaceRoot: parsed.MCP_WORKSPACE_ROOT,
      persistenceEnabled: parsed.MCP_PERSISTENCE_ENABLED,
      stateDir: resolve(parsed.MCP_WORKSPACE_ROOT, parsed.MCP_STATE_DIR),
      maxReadFileBytes: parsed.MCP_MAX_READ_FILE_BYTES,
      maxReadMultipleFiles: parsed.MCP_MAX_READ_MULTIPLE_FILES,
      maxReadMultipleFilesTotalBytes: parsed.MCP_MAX_READ_MULTIPLE_FILES_TOTAL_BYTES,
      processTimeoutMs: parsed.MCP_PROCESS_TIMEOUT_MS,
      processMaxStdoutBytes: parsed.MCP_PROCESS_MAX_STDOUT_BYTES,
      processMaxStderrBytes: parsed.MCP_PROCESS_MAX_STDERR_BYTES,
      proposalTtlMs: parsed.MCP_PROPOSAL_TTL_MS,
      searchMaxResults: parsed.MCP_SEARCH_MAX_RESULTS,
      searchMaxFileBytes: parsed.MCP_SEARCH_MAX_FILE_BYTES,
      overviewMaxEntries: parsed.MCP_OVERVIEW_MAX_ENTRIES,
      listDirectoryMaxEntries: parsed.MCP_LIST_DIRECTORY_MAX_ENTRIES,
    };
  } catch (error) {
    if (error instanceof ZodError) {
      throw new ConfigurationError("Invalid server configuration.", {
        issues: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    throw error;
  }
}
