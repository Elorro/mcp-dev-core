import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";

import { z } from "zod";

export const logLevelSchema = z.enum(["debug", "info", "warn", "error"]);
export const executionModeSchema = z.enum(["safe", "normal", "trusted"]);

const positiveIntegerFromEnv = (defaultValue: number) =>
  z.coerce.number().int().positive().default(defaultValue);

const workspaceRootSchema = z
  .string()
  .trim()
  .min(1)
  .default(process.cwd())
  .transform((value) => resolve(value))
  .refine((value) => existsSync(value), {
    message: "MCP_WORKSPACE_ROOT must exist.",
  })
  .refine((value) => existsSync(value) && statSync(value).isDirectory(), {
    message: "MCP_WORKSPACE_ROOT must point to a directory.",
  });

export const configSchema = z.object({
  MCP_SERVER_NAME: z.string().trim().min(1).default("mcp-dev-core"),
  MCP_SERVER_VERSION: z.string().trim().min(1).default("0.1.0"),
  LOG_LEVEL: logLevelSchema.default("info"),
  MCP_EXECUTION_MODE: executionModeSchema.default("safe"),
  MCP_WORKSPACE_ROOT: workspaceRootSchema,
  MCP_PERSISTENCE_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  MCP_STATE_DIR: z.string().trim().min(1).default(".mcp-dev-core/state"),
  MCP_MAX_READ_FILE_BYTES: positiveIntegerFromEnv(256 * 1024),
  MCP_MAX_READ_MULTIPLE_FILES: positiveIntegerFromEnv(10),
  MCP_MAX_READ_MULTIPLE_FILES_TOTAL_BYTES: positiveIntegerFromEnv(512 * 1024),
  MCP_PROCESS_TIMEOUT_MS: positiveIntegerFromEnv(60_000),
  MCP_PROCESS_MAX_STDOUT_BYTES: positiveIntegerFromEnv(64 * 1024),
  MCP_PROCESS_MAX_STDERR_BYTES: positiveIntegerFromEnv(64 * 1024),
  MCP_PROPOSAL_TTL_MS: positiveIntegerFromEnv(15 * 60 * 1000),
  MCP_SEARCH_MAX_RESULTS: positiveIntegerFromEnv(100),
  MCP_SEARCH_MAX_FILE_BYTES: positiveIntegerFromEnv(256 * 1024),
  MCP_OVERVIEW_MAX_ENTRIES: positiveIntegerFromEnv(30),
  MCP_LIST_DIRECTORY_MAX_ENTRIES: positiveIntegerFromEnv(100),
});

export type ConfigEnv = z.infer<typeof configSchema>;
