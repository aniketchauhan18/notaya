import { calculation } from "../verification/calculation.js";
import { z } from "zod";
const text = z.string().trim().min(1);
const id = text.regex(/^[A-Za-z][A-Za-z0-9:._-]*$/);
const ids = z.array(id).min(1);
const date = z.iso.date();
const source = z
  .object({
    id,
    title: text,
    creator: text,
    published: text,
    accessed: date,
    version: text.optional(),
    quality: z
      .object({
        type: text,
        authority: text,
        relevance: text,
        currency: text,
        limitations: text,
        access: z.enum(["inspected", "unavailable"]),
      })
      .optional(),
    url: z.url({ protocol: /^https?$/ }).optional(),
    file: text.optional(),
  })
  .refine((s) => !!s.url !== !!s.file, "Provide one URL or file");
export const schema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  research: z
    .object({
      questions: z
        .array(
          z.object({
            goal: id,
            question: text,
            claims: z.array(id),
            challenge: text,
            conclusion: text,
            status: z.enum(["answered", "limited", "open"]),
            gap: text.optional(),
          }),
        )
        .min(1),
      searches: z.array(
        z.object({
          method: z.enum(["web", "supplied"]),
          query: text,
          kept: z.array(id),
          decision: text,
        }),
      ),
    })
    .optional(),
  topic: text,
  calculations: z.array(calculation).optional(),
  learningDepth: z
    .enum(["foundation", "comprehensive", "advanced", "revision", "interview", "research"])
    .optional(),
  profile: z.enum(["book", "textbook", "compact", "mobile", "print", "one-page"]).optional(),
  audience: text,
  depth: z.enum(["quick", "full", "exhaustive"]),
  sourceMode: z.enum(["web", "supplied", "mixed", "provisional"]),
  scope: text,
  exclusions: z.array(text),
  researchDate: date,
  gaps: z.array(text),
  stopReason: text,
  sections: z
    .array(
      z.object({
        id,
        steps: z.array(z.object({ action: z.enum(["teach", "use"]), concept: id })).min(1),
      }),
    )
    .min(1),
  concepts: z
    .array(
      z.object({
        id,
        name: text,
        requires: z.array(id),
        assumed: z.boolean(),
        definition: text.optional(),
        motivation: text.optional(),
        misconception: text.optional(),
        boundary: text.optional(),
      }),
    )
    .min(1),
  goals: z.array(z.object({ id, task: text, concepts: ids, section: id })).min(1),
  exercises: z
    .array(
      z.object({
        id,
        goal: id,
        kind: z.enum(["worked", "guided", "independent"]),
        answer: id,
        rationale: text,
        prompt: text.optional(),
        solution: text.optional(),
        hint: text.optional(),
        change: text.optional(),
        mistake: text,
      }),
    )
    .min(1),
  claims: z.array(
    z.object({
      id,
      statement: text,
      section: id,
      conditions: text,
      kind: z.enum(["fact", "contested", "hypothetical", "derived"]),
      evidence: z
        .array(
          z.object({
            source: id,
            locator: text,
            origin: id.optional(),
            finding: text.optional(),
            role: z.enum(["supports", "challenges", "qualifies"]).optional(),
          }),
        )
        .default([]),
      reasoning: text.optional(),
      inputs: z.array(id).default([]),
      limitation: text.optional(),
    }),
  ),
  sources: z.array(source),
  figures: z.array(
    z.object({
      id,
      section: id,
      question: text,
      concepts: ids,
      spec: text.endsWith(".spec.json"),
      alt: text,
      exports: z.array(z.enum(["png", "excalidraw", "mmd"])).min(1),
    }),
  ),
});
export type Study = z.infer<typeof schema>;
export type Diagnostic = { code: string; path: string; message: string };
