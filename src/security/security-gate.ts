import type { ExecutionMode } from "../types/common.js";
import type { SecurityDecision, ToolSecurityPolicy } from "./types.js";

export class SecurityGate {
  evaluate(policy: ToolSecurityPolicy, executionMode: ExecutionMode): SecurityDecision {
    if (!policy.allowedExecutionModes.includes(executionMode)) {
      return {
        allowed: false,
        reasonCode: "execution_mode_blocked",
        message: `Tool is not allowed in execution mode "${executionMode}".`,
        executionMode,
        policy,
      };
    }

    if (policy.requiresApproval) {
      return {
        allowed: false,
        reasonCode: "approval_required",
        message: "Tool requires approval, but interactive approval is not enabled.",
        executionMode,
        policy,
      };
    }

    return {
      allowed: true,
      reasonCode: "allowed",
      message: "Tool execution allowed by security policy.",
      executionMode,
      policy,
    };
  }
}
