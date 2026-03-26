import { spawn } from "node:child_process";

import { ToolExecutionError } from "../utils/errors.js";

export interface ProcessExecutionRequest {
  command: string;
  args: string[];
}

export interface ProcessExecutionOptions {
  timeoutMs: number;
  maxStdoutBytes: number;
  maxStderrBytes: number;
}

export interface ProcessExecutionResult {
  command: string[];
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  truncated: boolean;
}

export class ProcessService {
  constructor(private readonly workspaceRoot: string) {}

  async runApprovedCommand(
    request: ProcessExecutionRequest,
    options: ProcessExecutionOptions,
  ): Promise<ProcessExecutionResult> {
    return new Promise((resolvePromise, rejectPromise) => {
      let stdout = "";
      let stderr = "";
      let stdoutTruncated = false;
      let stderrTruncated = false;
      let timedOut = false;

      const childProcess = spawn(request.command, request.args, {
        cwd: this.workspaceRoot,
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
      });

      const timeout = setTimeout(() => {
        timedOut = true;
        childProcess.kill("SIGTERM");
      }, options.timeoutMs);

      const appendChunk = (
        current: string,
        chunk: Buffer | string,
        maxBytes: number,
      ): { value: string; truncated: boolean } => {
        const currentBytes = Buffer.byteLength(current, "utf8");
        const normalizedChunk = typeof chunk === "string" ? chunk : chunk.toString("utf8");
        const chunkBytes = Buffer.byteLength(normalizedChunk, "utf8");

        if (currentBytes >= maxBytes) {
          return {
            value: current,
            truncated: true,
          };
        }

        const remaining = maxBytes - currentBytes;
        const normalizedChunkBuffer = Buffer.from(normalizedChunk, "utf8");
        const nextChunk = normalizedChunkBuffer.subarray(0, remaining).toString("utf8");

        return {
          value: current + nextChunk,
          truncated: chunkBytes > remaining,
        };
      };

      childProcess.stdout.on("data", (chunk: Buffer | string) => {
        const result = appendChunk(stdout, chunk, options.maxStdoutBytes);
        stdout = result.value;
        stdoutTruncated = stdoutTruncated || result.truncated;
      });

      childProcess.stderr.on("data", (chunk: Buffer | string) => {
        const result = appendChunk(stderr, chunk, options.maxStderrBytes);
        stderr = result.value;
        stderrTruncated = stderrTruncated || result.truncated;
      });

      childProcess.on("error", (error) => {
        clearTimeout(timeout);
        rejectPromise(
          new ToolExecutionError("Process could not be started.", {
            command: [request.command, ...request.args],
            cause: error.message,
          }),
        );
      });

      childProcess.on("close", (exitCode) => {
        clearTimeout(timeout);
        resolvePromise({
          command: [request.command, ...request.args],
          exitCode,
          stdout,
          stderr,
          timedOut,
          truncated: stdoutTruncated || stderrTruncated,
        });
      });
    });
  }
}
