import type { LogLevel } from "../types/common.js";

const levelWeight: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
}

export function createLogger(level: LogLevel): Logger {
  const shouldLog = (entryLevel: LogLevel): boolean =>
    levelWeight[entryLevel] >= levelWeight[level];

  const write = (
    entryLevel: LogLevel,
    message: string,
    context?: Record<string, unknown>,
  ): void => {
    if (!shouldLog(entryLevel)) {
      return;
    }

    const payload = {
      level: entryLevel,
      message,
      ...(context ? { context } : {}),
      timestamp: new Date().toISOString(),
    };

    const line = JSON.stringify(payload);

    if (entryLevel === "error") {
      process.stderr.write(`${line}\n`);
      return;
    }

    process.stdout.write(`${line}\n`);
  };

  return {
    debug: (message, context) => write("debug", message, context),
    info: (message, context) => write("info", message, context),
    warn: (message, context) => write("warn", message, context),
    error: (message, context) => write("error", message, context),
  };
}
