import { z } from "zod";

const LocalizedRequiredEsSchema = z.object({
  es: z.string().trim().min(1),
  en: z.string().optional(),
});

export const IsoDateOptionalSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa formato YYYY-MM-DD")
  .optional();

export const KnowledgeEntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "Usa kebab-case en minúsculas"),
  category: z.enum([
    "perfil",
    "disponibilidad",
    "stack",
    "buenas_practicas",
    "proyectos",
    "formacion",
    "proceso",
  ]),
  status: z.enum(["draft", "published"]).optional(),
  tags: z.array(z.string().trim().min(1)).min(1),
  aliases: z.array(z.string().trim().min(1)),
  level: z.enum(["dominio", "aprendiendo", "no_lo_he_trabajado"]),
  updatedAt: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/),
  validUntil: IsoDateOptionalSchema,
  referenceUrl: z.string().url().optional(),
  question: LocalizedRequiredEsSchema,
  answer: LocalizedRequiredEsSchema,
});

export const EntriesArraySchema = z.array(KnowledgeEntrySchema).min(1);

export const SuggestedChipSchema = z.object({
  entryId: z.string().trim().min(1),
  label: z.object({
    es: z.string().trim().min(1),
    en: z.string().trim().min(1),
  }),
});

export const ChipsArraySchema = z.array(SuggestedChipSchema);

export const ProfileInfoSchema = z.object({
  fullName: z.string(),
  role: z.string().trim().min(1),
  location: z.string(),
  workMode: z.string(),
  availability: z.object({
    labelEs: z.string().trim().min(1),
    labelEn: z.string().trim().min(1),
    validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    fallbackEs: z.string().trim().min(1),
    fallbackEn: z.string().trim().min(1),
  }),
  links: z.object({
    github: z.string(),
    linkedin: z.string(),
    cv: z.string(),
    repository: z.string(),
  }),
  updatedAt: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/),
});

export const UnworkedTopicsSchema = z.object({
  updatedAt: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/),
  note: z.string().optional(),
  topics: z.array(z.string().trim().min(1)),
});
