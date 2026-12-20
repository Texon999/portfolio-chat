import { z } from "zod";

export const LanguageSchema = z.enum(["es", "en"]);

export const ChatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "El mensaje no puede estar vacío.")
    .max(500, "Máximo 500 caracteres."),
  language: LanguageSchema.optional(),
});

export const ChipRequestSchema = z.object({
  entryId: z.string().trim().min(1, "entryId es obligatorio.").max(100),
  language: LanguageSchema.optional(),
});

export const ChatResponseSchema = z.object({
  requestId: z.string().uuid(),
  status: z.enum([
    "answered",
    "chip_direct",
    "filtered",
    "no_answer",
    "degraded",
    "expired",
  ]),
  language: LanguageSchema,
  answer: z.string(),
  usedEntryIds: z.array(z.string()),
  sources: z.array(
    z.object({
      id: z.string(),
      level: z.enum(["dominio", "aprendiendo", "no_lo_he_trabajado"]),
      updatedAt: z.string(),
      referenceUrl: z.string().url().optional(),
    }),
  ),
  usedLlm: z.boolean(),
  lowConfidence: z.boolean().optional(),
  note: z.string().optional(),
});
