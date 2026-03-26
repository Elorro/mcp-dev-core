import { z } from "zod";

import { toolMetaSchema } from "../schemas/tools.js";

export function createToolResultSchema<DataSchema extends z.ZodTypeAny>(
  dataSchema: DataSchema,
) {
  return z.object({
    ok: z.literal(true),
    data: dataSchema,
    meta: toolMetaSchema.optional(),
  });
}

export function createToolSuccessResult<TData>(
  data: TData,
  meta?: z.infer<typeof toolMetaSchema>,
) {
  return {
    ok: true as const,
    data,
    ...(meta ? { meta } : {}),
  };
}

export function createToolErrorResult(
  code: string,
  message: string,
  details?: Record<string, unknown>,
  meta?: z.infer<typeof toolMetaSchema>,
) {
  return {
    ok: false as const,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
    ...(meta ? { meta } : {}),
  };
}
