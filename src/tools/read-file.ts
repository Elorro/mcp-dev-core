import { z } from "zod";

import { readFileInputSchema } from "../schemas/tools.js";
import { FileSystemService } from "../services/filesystem-service.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

const readFileDataSchema = z.object({
  path: z.string(),
  extension: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  content: z.string(),
});

export const readFileTool = defineTool({
  name: "read_file",
  description: "Lee un archivo de texto dentro del workspace configurado.",
  security: {
    riskLevel: "low",
    capabilities: ["read_files"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: readFileInputSchema,
  outputSchema: createToolResultSchema(readFileDataSchema),
  async execute(input, dependencies) {
    const file = await dependencies.services.fileSystem.readWorkspaceTextFile(input.path, {
      maxBytes: dependencies.config.maxReadFileBytes,
    });

    return {
      structuredContent: createToolSuccessResult(
        {
          path: file.relativePath,
          extension: FileSystemService.getFileExtension(file.relativePath),
          sizeBytes: file.sizeBytes,
          content: file.content,
        },
        {
          workspaceRoot: dependencies.config.workspaceRoot,
          sizeBytes: file.sizeBytes,
        },
      ),
      text: [`path=${file.relativePath}`, `sizeBytes=${file.sizeBytes}`, "", file.content].join("\n"),
    };
  },
});
