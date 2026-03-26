import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { z } from "zod";

import { auditToolInvocation } from "../security/audit.js";
import type { ToolAuditEvent, ToolSecurityPolicy } from "../security/types.js";
import type { ToolDependencies } from "./types.js";
import { AppError, SecurityPolicyError, toError } from "../utils/errors.js";
import { createToolErrorResult } from "./result.js";

function extractTraceReferences(input: unknown): { sessionId?: string; proposalId?: string } {
  if (!input || typeof input !== "object") {
    return {};
  }

  const candidate = input as { sessionId?: unknown; proposalId?: unknown };

  return {
    ...(typeof candidate.sessionId === "string" ? { sessionId: candidate.sessionId } : {}),
    ...(typeof candidate.proposalId === "string" ? { proposalId: candidate.proposalId } : {}),
  };
}

function recordObservability(
  dependencies: ToolDependencies,
  event: ToolAuditEvent,
  input: unknown,
): void {
  dependencies.metricsStore.record(event);
  const traceRefs = extractTraceReferences(input);

  dependencies.traceStore.addTrace({
    toolName: event.toolName,
    startedAt: event.startedAt,
    finishedAt: event.finishedAt,
    durationMs: event.durationMs,
    outcome: event.outcome,
    executionMode: event.executionMode,
    securityDecision: {
      allowed: event.securityDecision.allowed,
      reasonCode: event.securityDecision.reasonCode,
      message: event.securityDecision.message,
    },
    ...(traceRefs.sessionId ? { sessionId: traceRefs.sessionId } : {}),
    ...(traceRefs.proposalId ? { proposalId: traceRefs.proposalId } : {}),
  });
}

export interface ToolExecutionSuccess<TStructuredContent> {
  structuredContent: TStructuredContent;
  text: string;
}

export interface ToolDefinition<
  TInputSchema extends z.ZodTypeAny,
  TOutputSchema extends z.ZodTypeAny,
> {
  name: string;
  description: string;
  security: ToolSecurityPolicy;
  resolveSecurityPolicy?(
    input: z.infer<TInputSchema>,
    dependencies: ToolDependencies,
  ): ToolSecurityPolicy;
  inputSchema: TInputSchema;
  outputSchema: TOutputSchema;
  execute(
    input: z.infer<TInputSchema>,
    dependencies: ToolDependencies,
  ): Promise<ToolExecutionSuccess<z.infer<TOutputSchema>>>;
}

export function defineTool<
  TInputSchema extends z.ZodTypeAny,
  TOutputSchema extends z.ZodTypeAny,
>(definition: ToolDefinition<TInputSchema, TOutputSchema>): ToolDefinition<TInputSchema, TOutputSchema> {
  return definition;
}

function toCallToolErrorResult(error: Error, toolName: string, executionMode: string): CallToolResult {
  const appError = error instanceof AppError ? error : undefined;
  const code = appError?.code ?? "UNEXPECTED_ERROR";
  const message = appError?.message ?? error.message;
  const details = appError?.details;

  return {
    isError: true,
    structuredContent: createToolErrorResult(code, message, details) as Record<string, unknown>,
    content: [
      {
        type: "text",
        text: `${code}: ${message} (tool=${toolName}, mode=${executionMode})`,
      },
    ],
  };
}

export async function executeToolPipeline(
  definition: ToolDefinition<z.ZodTypeAny, z.ZodTypeAny>,
  input: unknown,
  dependencies: ToolDependencies,
): Promise<CallToolResult> {
  const startedAt = new Date();
  const effectiveSecurityPolicy =
    definition.resolveSecurityPolicy?.(input as never, dependencies) ?? definition.security;
  const securityDecision = dependencies.securityGate.evaluate(
    effectiveSecurityPolicy,
    dependencies.config.executionMode,
  );

  if (!securityDecision.allowed) {
    const policyError = new SecurityPolicyError(securityDecision.message, {
      toolName: definition.name,
      reasonCode: securityDecision.reasonCode,
      executionMode: dependencies.config.executionMode,
    });
    const blockedResult = toCallToolErrorResult(
      policyError,
      definition.name,
      dependencies.config.executionMode,
    );

    const auditEvent = {
      toolName: definition.name,
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt.getTime(),
      executionMode: dependencies.config.executionMode,
      securityDecision,
      outcome: "blocked",
      metadata: {
        baseRiskLevel: definition.security.riskLevel,
        riskLevel: effectiveSecurityPolicy.riskLevel,
        capabilities: effectiveSecurityPolicy.capabilities,
      },
    } satisfies ToolAuditEvent;

    recordObservability(dependencies, auditEvent, input);
    auditToolInvocation(dependencies.logger, auditEvent, dependencies.auditBuffer);

    return blockedResult;
  }

  try {
    const result = await definition.execute(input as never, dependencies);
    const finishedAt = new Date();

    const auditEvent = {
      toolName: definition.name,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      executionMode: dependencies.config.executionMode,
      securityDecision,
      outcome: "success",
      metadata: {
        baseRiskLevel: definition.security.riskLevel,
        riskLevel: effectiveSecurityPolicy.riskLevel,
        capabilities: effectiveSecurityPolicy.capabilities,
      },
    } satisfies ToolAuditEvent;

    recordObservability(dependencies, auditEvent, input);
    auditToolInvocation(dependencies.logger, auditEvent, dependencies.auditBuffer);

    return {
      structuredContent: result.structuredContent as Record<string, unknown>,
      content: [
        {
          type: "text",
          text: result.text,
        },
      ],
    };
  } catch (error) {
    const resolvedError = toError(error);
    const finishedAt = new Date();

    const auditEvent = {
      toolName: definition.name,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      executionMode: dependencies.config.executionMode,
      securityDecision,
      outcome: "error",
      metadata: {
        baseRiskLevel: definition.security.riskLevel,
        riskLevel: effectiveSecurityPolicy.riskLevel,
        capabilities: effectiveSecurityPolicy.capabilities,
      },
    } satisfies ToolAuditEvent;

    recordObservability(dependencies, auditEvent, input);
    auditToolInvocation(dependencies.logger, auditEvent, dependencies.auditBuffer);

    dependencies.logger.error("Tool execution failed", {
      toolName: definition.name,
      message: resolvedError.message,
      ...(resolvedError instanceof AppError && resolvedError.details
        ? { details: resolvedError.details }
        : {}),
    });

    return toCallToolErrorResult(
      resolvedError,
      definition.name,
      dependencies.config.executionMode,
    );
  }
}

export function registerToolDefinition(
  server: McpServer,
  definition: ToolDefinition<z.ZodTypeAny, z.ZodTypeAny>,
  dependencies: ToolDependencies,
): void {
  server.registerTool(definition.name, {
    description: definition.description,
    inputSchema: definition.inputSchema,
    outputSchema: definition.outputSchema,
  }, async (input): Promise<CallToolResult> => executeToolPipeline(definition, input, dependencies));
}
