import { processExecutionDataSchema, runTestsInputSchema } from "../schemas/tools.js";
import { ToolExecutionError } from "../utils/errors.js";
import { defineTool } from "./define-tool.js";
import { createToolResultSchema, createToolSuccessResult } from "./result.js";

export const runTestsTool = defineTool({
  name: "run_tests",
  description: "Ejecuta el script de tests del proyecto de forma controlada.",
  security: {
    riskLevel: "medium",
    capabilities: ["process_run"],
    requiresApproval: false,
    allowedExecutionModes: ["normal", "trusted"],
  },
  inputSchema: runTestsInputSchema,
  outputSchema: createToolResultSchema(processExecutionDataSchema),
  async execute(_input, dependencies) {
    const command = await dependencies.services.project.getScriptCommand(
      "test",
      dependencies.config.overviewMaxEntries,
    );

    if (!command) {
      throw new ToolExecutionError("No test script is available for this project.", {
        script: "test",
      });
    }

    const [executable, ...args] = command;

    if (!executable) {
      throw new ToolExecutionError("Resolved test command is empty.", {
        script: "test",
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
