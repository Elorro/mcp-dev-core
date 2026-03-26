import { z } from "zod";

import { fileReadErrorSchema, fileReadResultSchema, readMultipleFilesInputSchema } from "../schemas/tools.js";
import { FileSystemService } from "../services/filesystem-service.js";
import { AppError, ToolExecutionError, toError } from "../utils/errors.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

const readMultipleFilesDataSchema = z.object({
  files: z.array(fileReadResultSchema),
  errors: z.array(fileReadErrorSchema),
});

export const readMultipleFilesTool = defineTool({
  name: "read_multiple_files",
  description: "Lee varios archivos de texto del workspace en una sola invocacion.",
  security: {
    riskLevel: "low",
    capabilities: ["read_files"],
    requiresApproval: false,
    allowedExecutionModes: ["safe", "normal", "trusted"],
  },
  inputSchema: readMultipleFilesInputSchema,
  outputSchema: createToolResultSchema(readMultipleFilesDataSchema),
  async execute(input, dependencies) {
    const files: Array<z.infer<typeof fileReadResultSchema>> = [];
    const errors: Array<z.infer<typeof fileReadErrorSchema>> = [];
    const uniquePaths = [...new Set(input.paths)];

    if (uniquePaths.length > dependencies.config.maxReadMultipleFiles) {
      throw new ToolExecutionError("Too many files requested.", {
        requestedFiles: uniquePaths.length,
        maxFiles: dependencies.config.maxReadMultipleFiles,
      });
    }

    let totalBytes = 0;

    for (const path of uniquePaths) {
      try {
        const file = await dependencies.services.fileSystem.readWorkspaceTextFile(path, {
          maxBytes: dependencies.config.maxReadFileBytes,
        });

        if (totalBytes + file.sizeBytes > dependencies.config.maxReadMultipleFilesTotalBytes) {
          errors.push({
            path,
            code: "AGGREGATE_LIMIT_EXCEEDED",
            message: "Reading this file would exceed the aggregate size limit for the request.",
          });
          continue;
        }

        totalBytes += file.sizeBytes;
        files.push({
          path: file.relativePath,
          extension: FileSystemService.getFileExtension(file.relativePath),
          sizeBytes: file.sizeBytes,
          content: file.content,
        });
      } catch (error) {
        const resolvedError = toError(error);
        const appError = resolvedError instanceof AppError ? resolvedError : undefined;

        errors.push({
          path,
          code: appError?.code ?? "READ_FAILED",
          message: resolvedError.message,
        });
      }
    }

    return {
      structuredContent: createToolSuccessResult(
        {
          files,
          errors,
        },
        {
          workspaceRoot: dependencies.config.workspaceRoot,
          resultCount: files.length,
          sizeBytes: totalBytes,
        },
      ),
      text: [`filesRead=${files.length}`, `fileErrors=${errors.length}`, `totalBytes=${totalBytes}`].join(
        "\n",
      ),
    };
  },
});
