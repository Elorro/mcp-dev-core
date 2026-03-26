import { z } from "zod";

import {
  DEFAULT_IGNORED_DIRECTORIES,
} from "../services/filesystem-service.js";
import { searchCodebaseInputSchema, searchMatchSchema } from "../schemas/tools.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

const searchCodebaseDataSchema = z.object({
  query: z.string(),
  matches: z.array(searchMatchSchema),
});

export const searchCodebaseTool = defineTool({
  name: "search_codebase",
  description: "Busca texto dentro del workspace y devuelve coincidencias relevantes.",
  security: {
    riskLevel: "low",
    capabilities: ["search_code", "read_files"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: searchCodebaseInputSchema,
  outputSchema: createToolResultSchema(searchCodebaseDataSchema),
  async execute(input, dependencies) {
    const maxResults = input.maxResults ?? dependencies.config.searchMaxResults;
    const matches = await dependencies.services.fileSystem.searchTextInWorkspace({
      query: input.query,
      maxResults,
      maxFileBytes: dependencies.config.searchMaxFileBytes,
      ignoredDirectories: DEFAULT_IGNORED_DIRECTORIES,
    });

    return {
      structuredContent: createToolSuccessResult(
        {
          query: input.query,
          matches,
        },
        {
          workspaceRoot: dependencies.config.workspaceRoot,
          query: input.query,
          resultCount: matches.length,
          truncated: matches.length >= maxResults,
        },
      ),
      text: matches.length === 0
        ? `No matches found for query="${input.query}".`
        : matches
            .map((match) => `${match.path}:${match.line}: ${match.snippet}`)
            .join("\n"),
    };
  },
});
