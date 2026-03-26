import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { toError } from "../utils/errors.js";
import { loadConfig } from "./config.js";
import { createLogger } from "./logger.js";
import { createServer } from "./create-server.js";

export async function startServer(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);
  const server = createServer(config, logger);
  const transport = new StdioServerTransport();

  logger.info("Starting MCP server", {
    serverName: config.serverName,
    serverVersion: config.serverVersion,
  });

  await server.connect(transport);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startServer().catch((error: unknown) => {
    const resolvedError = toError(error);
    process.stderr.write(
      `${JSON.stringify({ level: "error", message: resolvedError.message, timestamp: new Date().toISOString() })}\n`,
    );
    process.exitCode = 1;
  });
}
