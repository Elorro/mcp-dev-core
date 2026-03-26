import { processExecutionDataSchema, runLinterInputSchema } from "../schemas/tools.js";
import { ToolExecutionError } from "../utils/errors.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const runLinterTool = defineTool({
  name: "run_linter",
  description: "Ejecuta el script de lint del proyecto de forma controlada.",
  security: {
    riskLevel: "medium",
    capabilities: ["process_run"],
    requiresApproval: false,
    allowedExecutionModes: ["normal", "trusted"],
  },
  inputSchema: runLinterInputSchema,
  outputSchema: createToolResultSchema(processExecutionDataSchema),
  async execute(_input, dependencies) {
    const command = await dependencies.services.project.getScriptCommand(
      "lint",
      dependencies.config.overviewMaxEntries,
    );

    if (!command) {
      throw new ToolExecutionError("No lint script is available for this project.", {
        script: "lint",
      });
    }

    const [executable, ...args] = command;

    if (!executable) {
      throw new ToolExecutionError("Resolved lint command is empty.", {
        script: "lint",
      });
    }

    const result = await dependencies.services.process.runApprovedCommand(
      {
        command: executable,
        args,
      },
      {
        timeoutMs: dependencies.config.processTimeoutMs,
        maxStdoutBytes: dependencies.config.processMaxStdoutBytes,
        maxStderrBytes: dependencies.config.processMaxStderrBytes,
      },
    );

    return {
      structuredContent: createToolSuccessResult(result, {
        workspaceRoot: dependencies.config.workspaceRoot,
        truncated: result.truncated,
      }),
      text: [
        `command=${result.command.join(" ")}`,
        `exitCode=${result.exitCode ?? "null"}`,
        `timedOut=${result.timedOut}`,
        `truncated=${result.truncated}`,
      ].join("\n"),
    };
  },
});
