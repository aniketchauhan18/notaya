import type { Diagnostic } from "../research/schema.js";

// Guide quality gate: catches the faults a reader sees first. The same
// diagram reused across lessons, sentences repeated between lessons, and
// one-line lesson bodies. Duplication is an error; thinness is a warning
// because short revision lessons can be legitimate.
export function guideQuality(
  chapters: { key: string; bodyText: string; figureSpecs: string[] }[],
): { errors: string[]; warnings: Diagnostic[] } {
  const errors: string[] = [];
  const warnings: Diagnostic[] = [];
  const specOwner = new Map<string, string>();
  const sentenceOwner = new Map<string, string>();
  for (const c of chapters) {
    const words = c.bodyText.split(/\s+/).filter(Boolean).length;
    if (words < 80)
      warnings.push({
        code: "THIN_BODY",
        path: c.key,
        message:
          "Lesson " + c.key + " body is thin (" + words + " words); explain, do not summarise",
      });
    for (const spec of c.figureSpecs) {
      const owner = specOwner.get(spec);
      if (owner && owner !== c.key)
        errors.push(
          "Lessons " +
            owner +
            " and " +
            c.key +
            " reuse the identical diagram; draw a distinct figure per lesson",
        );
      else specOwner.set(spec, c.key);
    }
    for (const raw of c.bodyText.split(/(?<=[.!?])\s+/)) {
      const sentence = raw.trim().toLowerCase();
      if (sentence.split(/\s+/).length < 8) continue;
      const owner = sentenceOwner.get(sentence);
      if (owner && owner !== c.key)
        errors.push(
          "Sentence repeated in lessons " +
            owner +
            " and " +
            c.key +
            ": " +
            raw.trim().slice(0, 80),
        );
      else sentenceOwner.set(sentence, c.key);
    }
  }
  return { errors, warnings };
}
