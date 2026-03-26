import type { ExecutionMode } from "../types/common.js";

export type ToolRiskLevel = "low" | "medium" | "high";

export type ToolCapability =
  | "read_files"
  | "search_code"
  | "context_read"
  | "context_write"
  | "git_read"
  | "git_write"
  | "audit_read"
  | "admin_read"
  | "process_run"
  | "proposal_approve"
  | "write_files";

export interface ToolSecurityPolicy {
  riskLevel: ToolRiskLevel;
  capabilities: readonly ToolCapability[];
  requiresApproval: boolean;
  allowedExecutionModes: readonly ExecutionMode[];
}

export interface SecurityDecision {
  allowed: boolean;
  reasonCode: "allowed" | "execution_mode_blocked" | "approval_required";
  message: string;
  executionMode: ExecutionMode;
  policy: ToolSecurityPolicy;
}

export interface ToolAuditEvent {
  toolName: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  executionMode: ExecutionMode;
  securityDecision: SecurityDecision;
  outcome: "success" | "error" | "blocked";
  metadata?: Record<string, unknown>;
}
