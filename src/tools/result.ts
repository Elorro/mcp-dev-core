import { z } from "zod";

import { toolMetaSchema } from "../schemas/tools.js";

const toolErrorSchema = z.object({
  ok: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
  meta: toolMetaSchema.optional(),
});

export function createToolResultSchema<DataSchema extends z.ZodTypeAny>(
  dataSchema: DataSchema,
) {
  const successSchema = z.object({
    ok: z.literal(true),
    data: dataSchema,
    meta: toolMetaSchema.optional(),
  });

  return z.discriminatedUnion("ok", [successSchema, toolErrorSchema]);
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
