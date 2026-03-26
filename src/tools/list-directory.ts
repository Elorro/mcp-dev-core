import { z } from "zod";

import { directoryEntrySchema, listDirectoryInputSchema } from "../schemas/tools.js";
import { DEFAULT_IGNORED_DIRECTORIES } from "../services/filesystem-service.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

const listDirectoryDataSchema = z.object({
  path: z.string(),
  entries: z.array(directoryEntrySchema),
});

export const listDirectoryTool = defineTool({
  name: "list_directory",
  description: "Lista una sola capa del directorio solicitado dentro del workspace.",
  security: {
    riskLevel: "low",
    capabilities: ["read_files"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: listDirectoryInputSchema,
  outputSchema: createToolResultSchema(listDirectoryDataSchema),
  async execute(input, dependencies) {
    const entries = await dependencies.services.fileSystem.listDirectory(
      input.path,
      dependencies.config.listDirectoryMaxEntries,
      DEFAULT_IGNORED_DIRECTORIES,
    );

    return {
      structuredContent: createToolSuccessResult(
        {
          path: input.path,
          entries,
        },
        {
          workspaceRoot: dependencies.config.workspaceRoot,
          resultCount: entries.length,
        },
      ),
      text:
        entries.length === 0
          ? `Directory "${input.path}" is empty.`
          : entries.map((entry) => `${entry.kind}: ${entry.relativePath}`).join("\n"),
    };
  },
});
