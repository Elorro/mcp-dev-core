import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { loadConfig } from "./config.js";
import { createLogger } from "./logger.js";
import { createServer } from "./create-server.js";

export async function startServer(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);
  const server = createServer(config, logger);
  const transport = new StdioServerTransport();
  const keepAliveTimer = setInterval(() => undefined, 60_000);

  logger.info("Starting MCP server", {
    serverName: config.serverName,
    serverVersion: config.serverVersion,
  });

  try {
    await server.connect(transport);
    await new Promise<void>((resolve) => {
      const shutdown = () => {
        clearInterval(keepAliveTimer);
        resolve();
      };

      process.once("SIGINT", shutdown);
      process.once("SIGTERM", shutdown);
    });
  } finally {
    clearInterval(keepAliveTimer);
  }
}
