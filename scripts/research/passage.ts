import type { Study, Diagnostic } from "./study.js";
import { escapeTex } from "../authoring/author.js";
export function passages(study: Study, tex: string, pdf: string, errors: Diagnostic[]) {
  const pages = pdf.split("\f");
  const normal = (s: string) =>
    s
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, "");
  const location = (value: string) =>
    pages.findIndex(
      (p, i) =>
        normal(p + (pages[i + 1] ?? "")).includes(normal(value)) &&
        normal(p).includes(normal(value).slice(0, 12)),
    ) + 1;
  const coverage = study.goals.map((g) => ({
    goal: g.id,
    exercises: study.exercises
      .filter((e) => e.goal === g.id)
      .map((e) => ({ kind: e.kind, id: e.id, transfer: !!e.change })),
  }));
  if (study.schemaVersion !== 3) return { coverage, passages: "legacy" };
  const issue = (code: string, path: string, message: string) =>
    errors.push({ code, path, message });
  const mapped = study.claims.map((c) => {
    const start = tex.indexOf("\\label{" + c.id + "}");
    const section = tex.lastIndexOf("\\lesson{", start);
    const paragraph = tex.slice(start).split(/\n\s*\n/)[0];
    const citations = [...paragraph.matchAll(/\\cite\{([^}]+)\}/g)].flatMap((m) => m[1].split(","));
    const page = location(c.statement);
    if (
      start < 0 ||
      !tex.startsWith("\\lesson{" + c.section + "}", section) ||
      !paragraph.includes(escapeTex(c.statement)) ||
      !page
    )
      issue(
        "CLAIM_TEXT",
        c.id,
        "Place the claim in its declared lesson with a label and its complete printed text",
      );
    for (const e of c.evidence)
      if (!citations.includes(e.source))
        issue("CLAIM_CITATION", c.id, "Cite " + e.source + " at the claim");
    return { id: c.id, page, section: c.section, citations, evidence: c.evidence };
  });
  const printed = normal(pdf);
  for (const e of study.exercises)
    for (const field of ["prompt", "solution"] as const)
      if (
        !printed.includes(
          normal(
            (e[field] ?? "").replace(/@value\(([a-zA-Z][a-zA-Z0-9-]*)\)/g, (_, id) => {
              const c = study.calculations?.find((v) => v.id === id);
              return c ? c.expected + (c.unit ?? "") : "";
            }),
          ),
        )
      )
        issue("EXERCISE_TEXT", e.id, "Missing printed " + field);
  for (const q of study.research?.questions ?? [])
    if (q.gap && !printed.includes(normal(q.gap)))
      issue("HIDDEN_GAP", q.goal, "Print the evidence gap");
  return { coverage, passages: mapped };
}
