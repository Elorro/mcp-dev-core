export type LogLevel = "debug" | "info" | "warn" | "error";
export type ExecutionMode = "safe" | "normal" | "trusted";

export interface AppConfig {
  serverName: string;
  serverVersion: string;
  logLevel: LogLevel;
  executionMode: ExecutionMode;
  workspaceRoot: string;
  persistenceEnabled: boolean;
  stateDir: string;
  maxReadFileBytes: number;
  maxReadMultipleFiles: number;
  maxReadMultipleFilesTotalBytes: number;
  processTimeoutMs: number;
  processMaxStdoutBytes: number;
  processMaxStderrBytes: number;
  proposalTtlMs: number;
  searchMaxResults: number;
  searchMaxFileBytes: number;
  overviewMaxEntries: number;
  listDirectoryMaxEntries: number;
}
