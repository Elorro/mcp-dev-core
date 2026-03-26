export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class ConfigurationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, "CONFIGURATION_ERROR", details);
  }
}

export class FileAccessError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, "FILE_ACCESS_ERROR", details);
  }
}

export class FileContentError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, "FILE_CONTENT_ERROR", details);
  }
}

export class ToolExecutionError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, "TOOL_EXECUTION_ERROR", details);
  }
}

export class SecurityPolicyError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, "SECURITY_POLICY_BLOCKED", details);
  }
}

export class ProposalError extends AppError {
  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message, code, details);
  }
}

export class ArtifactError extends AppError {
  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message, code, details);
  }
}

export class SessionError extends AppError {
  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message, code, details);
  }
}

export class GitOperationError extends AppError {
  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message, code, details);
  }
}

export class StatePersistenceError extends AppError {
  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message, code, details);
  }
}

export function toError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }

  return new Error(typeof error === "string" ? error : "Unknown error");
}
