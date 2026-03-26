import { describe, expect, it } from "vitest";

import { loadConfig } from "../src/server/config.js";
import { createLogger } from "../src/server/logger.js";
import { createServer } from "../src/server/create-server.js";

describe("mcp-dev-core smoke", () => {
  it("creates the MCP server with valid config", () => {
    const config = loadConfig({
      MCP_SERVER_NAME: "mcp-dev-core-test",
      MCP_SERVER_VERSION: "0.1.0-test",
      LOG_LEVEL: "debug",
      MCP_EXECUTION_MODE: "safe",
      MCP_WORKSPACE_ROOT: "/home/elorro/mcp-dev-core",
      MCP_PERSISTENCE_ENABLED: "false",
      MCP_STATE_DIR: ".mcp-dev-core/state",
      MCP_MAX_READ_FILE_BYTES: "1024",
      MCP_MAX_READ_MULTIPLE_FILES: "5",
      MCP_MAX_READ_MULTIPLE_FILES_TOTAL_BYTES: "8192",
      MCP_PROCESS_TIMEOUT_MS: "1000",
      MCP_PROCESS_MAX_STDOUT_BYTES: "4096",
      MCP_PROCESS_MAX_STDERR_BYTES: "4096",
      MCP_PROPOSAL_TTL_MS: "60000",
      MCP_SEARCH_MAX_RESULTS: "10",
      MCP_SEARCH_MAX_FILE_BYTES: "4096",
      MCP_OVERVIEW_MAX_ENTRIES: "10",
      MCP_LIST_DIRECTORY_MAX_ENTRIES: "20",
    });

    const logger = createLogger(config.logLevel);
    const server = createServer(config, logger);

    expect(server).toBeDefined();
  });
});
