import { toError } from "../utils/errors.js";
import { startServer } from "./index.js";

try {
  await startServer();
} catch (error: unknown) {
  const resolvedError = toError(error);
  process.stderr.write(
    `${JSON.stringify({ level: "error", message: resolvedError.message, timestamp: new Date().toISOString() })}\n`,
  );
  process.exitCode = 1;
}
