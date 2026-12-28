import { z } from "zod";
import { defaults } from "../core/paths.js";
import { schema } from "../research/schema.js";
const text = z.string().trim().min(1);
const id = text.regex(/^[a-zA-Z][a-zA-Z0-9-]*$/);
const question = z.object({ prompt: text, solution: text, rationale: text, mistake: text });
const cell = z.union([z.string(), z.number()]).transform(String);
const block = z.union([
  z.object({ text }).strict(),
  z
    .object({
      code: z
        .object({
          lang: text.default("text"),
          caption: text.optional(),
          filename: text.optional(),
          source: z.string().min(1),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      table: z
        .object({ caption: text, head: z.array(text).min(1), rows: z.array(z.array(cell)).min(1) })
        .strict(),
    })
    .strict(),
]);
const chapter = z
  .object({
    title: text,
    objective: text,
    concept: text,
    requires: z.array(id).default([]),
    motivation: text,
    definition: text,
    body: z.union([text, z.array(block).min(1)]),
    boundary: text,
    misconception: text,
    question: text,
    challenge: text,
    conclusion: text,
    status: z.enum(["answered", "limited", "open"]),
    gap: text.optional(),
    claims: z.array(schema.shape.claims.element.omit({ section: true })),
    worked: question,
    workedGrid: z
      .object({
        rows: z.number().int().min(1).max(6),
        columns: z.number().int().min(1).max(8),
      })
      .strict()
      .optional(),
    guided: question.extend({ hint: text }),
    independent: question.extend({ change: text }),
    figures: z
      .array(
        z.object({
          id,
          caption: text,
          question: text,
          spec: text.regex(/^[a-zA-Z0-9_/-]+\.spec\.json$/),
        }),
      )
      .default([]),
  })
  .strict();
export const input = z
  .object({
    title: text,
    shortTitle: text.optional(),
    subtitle: text.optional(),
    language: text.optional(),
    workspace: z.boolean().default(false),
    glossary: z.array(z.object({ term: text, meaning: text }).strict()).default([]),
    review: z.array(z.object({ question: text, answer: text }).strict()).default([]),
    audience: text.default(defaults.learning.audience),
    depth: z
      .enum(["foundation", "comprehensive", "advanced", "revision", "interview", "research"])
      .default(defaults.learning.depth as "comprehensive"),
    profile: text.default(defaults.document.profile),
    scope: text,
    exclusions: z.array(text).default([]),
    sourceMode: schema.shape.sourceMode,
    researchDate: schema.shape.researchDate,
    stopReason: text,
    gaps: z.array(text).default([]),
    sources: schema.shape.sources,
    searches: schema.shape.research.unwrap().shape.searches,
    chapters: z.record(id, chapter),
    calculations: z.array(z.unknown()).default([]),
  })
  .strict();
