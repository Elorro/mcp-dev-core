import { describe, expect, it } from "vitest";

import { InMemoryAuditBuffer } from "../src/security/audit-buffer.js";

describe("audit buffer", () => {
  it("keeps recent events within the configured limit", () => {
    const buffer = new InMemoryAuditBuffer(2);

    buffer.addEvent({
      toolName: "one",
      startedAt: "2026-03-26T00:00:00.000Z",
      finishedAt: "2026-03-26T00:00:00.050Z",
      durationMs: 50,
      executionMode: "safe",
      securityDecision: {
        allowed: true,
        reasonCode: "allowed",
        message: "Allowed.",
        executionMode: "safe",
        policy: {
          riskLevel: "low",
          capabilities: ["context_read"],
          requiresApproval: false,
          allowedExecutionModes: ["safe", "normal", "trusted"],
        },
      },
      outcome: "success",
    });
    buffer.addEvent({
      toolName: "two",
      startedAt: "2026-03-26T00:00:01.000Z",
      finishedAt: "2026-03-26T00:00:01.050Z",
      durationMs: 50,
      executionMode: "safe",
      securityDecision: {
        allowed: true,
        reasonCode: "allowed",
        message: "Allowed.",
        executionMode: "safe",
        policy: {
          riskLevel: "low",
          capabilities: ["context_read"],
          requiresApproval: false,
          allowedExecutionModes: ["safe", "normal", "trusted"],
        },
      },
      outcome: "success",
    });
    buffer.addEvent({
      toolName: "three",
      startedAt: "2026-03-26T00:00:02.000Z",
      finishedAt: "2026-03-26T00:00:02.050Z",
      durationMs: 50,
      executionMode: "safe",
      securityDecision: {
        allowed: true,
        reasonCode: "allowed",
        message: "Allowed.",
        executionMode: "safe",
        policy: {
          riskLevel: "low",
          capabilities: ["context_read"],
          requiresApproval: false,
          allowedExecutionModes: ["safe", "normal", "trusted"],
        },
      },
      outcome: "success",
    });

    const events = buffer.listEvents();

    expect(events).toHaveLength(2);
    expect(events[0]?.toolName).toBe("three");
    expect(events[1]?.toolName).toBe("two");
  });
});
