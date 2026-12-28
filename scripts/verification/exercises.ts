import { parseInline, type InlineToken } from "../authoring/inline.js";
import type { Study } from "../research/schema.js";
import type { ExerciseSegment } from "../pdf/layout/exercises.js";
export function normalizePrintedText(v: string) {
  return v
    .normalize("NFKC")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[−–]/g, "-")
    .replace(/\u02dc/g, "~")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function expectedExerciseText(
  raw: string,
  calculations?: Study["calculations"],
): { text: string; unresolved: boolean } {
  let unresolved = false;
  let tokens: InlineToken[];
  try {
    tokens = parseInline(raw);
  } catch {
    return { text: "", unresolved: true };
  }
  const render = (list: InlineToken[]): string =>
    list
      .map((tok) => {
        switch (tok.kind) {
          case "text":
            return tok.value
              .normalize("NFKC")
              .replace(/[“”]/g, '"')
              .replace(/[‘’]/g, "'")
              .replace(/[−–]/g, "-")
              .replace(/\u00a0/g, " ");
          case "escape":
          case "url":
            return tok.value;
          case "code":
            return tok.value.normalize("NFKC");
          case "value": {
            const c = calculations?.find((x) => x.id === tok.id);
            return c ? c.expected + (c.unit ? " " + c.unit : "") : "";
          }
          case "bold":
          case "italic":
            return render(tok.tokens);
          case "math":
            if (/\\[a-zA-Z]+/.test(tok.value)) unresolved = true;
            return tok.value
              .normalize("NFKC")
              .replace(/[−–]/g, "-")
              .replace(/\u00a0/g, " ");
        }
      })
      .join("");
  const text = render(tokens).replace(/\s+/g, " ").trim();
  return { text, unresolved };
}
export function exerciseTextMatches(
  actualRaw: string,
  expectedRaw: string,
  field: "prompt" | "solution",
  calculations?: Study["calculations"],
) {
  const actual = normalizePrintedText(actualRaw);
  const { text: expected, unresolved } = expectedExerciseText(expectedRaw, calculations);
  if (unresolved) return true;
  if (field === "prompt")
    return actual === expected || (!expected.endsWith("?") && actual === expected + "?");
  return actual === expected;
}
export function expectedExerciseSegments(
  raw: string,
  calculations?: Study["calculations"],
): { segments: ExerciseSegment[]; unresolved: boolean } {
  let unresolved = false;
  let tokens: InlineToken[];
  try {
    tokens = parseInline(raw);
  } catch {
    return { segments: [], unresolved: true };
  }
  const segments: ExerciseSegment[] = [];
  const pushProse = (text: string) => {
    const clean = text
      .normalize("NFKC")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[−–]/g, "-")
      .replace(/\u00a0/g, " ");
    if (!clean) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.kind === "prose") prev.text += clean;
    else segments.push({ kind: "prose", text: clean });
  };
  const walk = (list: InlineToken[]) => {
    for (const tok of list) {
      switch (tok.kind) {
        case "text":
          pushProse(tok.value);
          break;
        case "escape":
        case "url":
          pushProse(tok.value);
          break;
        case "code":
          segments.push({ kind: "code", text: tok.value.normalize("NFKC") });
          break;
        case "value": {
          const c = calculations?.find((x) => x.id === tok.id);
          pushProse(c ? c.expected + (c.unit ? " " + c.unit : "") : "");
          break;
        }
        case "bold":
        case "italic":
          walk(tok.tokens);
          break;
        case "math":
          if (/\\[a-zA-Z]+/.test(tok.value)) unresolved = true;
          pushProse(tok.value);
          break;
      }
    }
  };
  walk(tokens);
  for (const s of segments) {
    if (s.kind === "prose") s.text = s.text.replace(/\s+/g, " ").trim();
  }
  return {
    segments: segments.filter((s) => s.kind === "code" || s.text.length > 0),
    unresolved,
  };
}
export function exerciseSegmentsMatch(
  actualSegments: ExerciseSegment[],
  expectedRaw: string,
  field: "prompt" | "solution",
  calculations?: Study["calculations"],
): "match" | "mismatch" | "unverified" {
  const { segments: expected, unresolved } = expectedExerciseSegments(expectedRaw, calculations);
  if (unresolved) return "unverified";
  const actualCode = actualSegments.filter((s) => s.kind === "code");
  const expectedCode = expected.filter((s) => s.kind === "code");
  if (!expectedCode.length && !actualCode.length) {
    const actualText = actualSegments.map((s) => s.text).join(" ");
    return exerciseTextMatches(actualText, expectedRaw, field, calculations) ? "match" : "mismatch";
  }
  if (actualCode.length !== expectedCode.length || actualCode.some((c) => c.ambiguous)) {
    return "unverified";
  }
  for (let i = 0; i < expectedCode.length; i++) {
    const actualText = actualCode[i].text.normalize("NFKC").replace(/\u02dc/g, "~");
    const expectedText = expectedCode[i].text;
    if (actualCode[i].wrapped && / {2,}|^ | $/.test(expectedText)) {
      if (actualText !== expectedText) return "unverified";
    } else if (actualText !== expectedText) {
      return "mismatch";
    }
  }
  const actualProse = normalizePrintedText(
    actualSegments
      .filter((s) => s.kind === "prose")
      .map((s) => s.text)
      .join(" "),
  );
  const expectedProse = normalizePrintedText(
    expected
      .filter((s) => s.kind === "prose")
      .map((s) => s.text)
      .join(" "),
  );
  if (actualProse === expectedProse) return "match";
  if (
    field === "prompt" &&
    !expectedRaw.trim().endsWith("?") &&
    (actualProse === (expectedProse ? expectedProse + "?" : "?") ||
      actualProse === (expectedProse ? expectedProse + " ?" : "?"))
  ) {
    return "match";
  }
  return "mismatch";
}
