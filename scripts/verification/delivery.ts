import type { Study, Diagnostic } from "../research/study.js";

const RESEARCH_CODES = new Set([
  "CITATION",
  "CLAIM_TEXT",
  "CLAIM_CITATION",
  "HIDDEN_GAP",
  "EVIDENCE",
  "OPEN",
  "PROVISIONAL",
  "SOURCE_MODE",
  "UNUSED",
  "QUALITY",
  "ACCESS",
  "ORIGIN",
  "SUPPORT",
  "COUNTERPOINT",
  "COVERAGE",
  "RESEARCH",
  "SEARCH",
  "GAP",
  "ORPHAN",
  "REASONING",
  "INPUTS",
  "DATE",
  "LIMIT",
  "VERSION",
]);
const CLAIM_LOCATION_CODES = new Set(["CLAIM_TEXT", "CLAIM_CITATION"]);
const EXERCISE_CODES = new Set([
  "LABEL",
  "EXERCISE",
  "EXERCISE_TEXT",
  "EXERCISE_UNTRACKED",
  "EXERCISE_UNVERIFIED",
  "ANSWER",
  "DUPLICATE_TASK",
  "TRANSFER",
  "GUIDANCE",
  "SOLUTION",
  "EARLY_ANSWER",
]);
const NUMERICAL_CODES = new Set([
  "ARITHMETIC",
  "PRINTED_VALUE",
  "CALCULATION",
  "CALCULATION_TARGET",
]);
const DIAGRAM_CODES = new Set([
  "FIGURE",
  "FIGURE_UNTRACKED",
  "FIGURE_AXIS",
  "CLIPPED_FIGURE",
  "DIAGRAM_FONT",
  "EXPORTS",
  "DETACHED_CAPTION",
  "CAPTION_AXIS",
  "CAPTION_UNMEASURED",
  "CAPTION_ORPHAN",
]);
const PRESENTATION_CODES = new Set([
  "PDF",
  "BUILD",
  "LOG",
  "STALE",
  "RECEIPT",
  "TEXT",
  "EMPTY",
  "MEASURE",
  "HEADER_OVERLAP",
  "FONT",
  "FONT_FAMILY",
  "PROFILE",
  "FOLIO",
  "PAGE_EDGE",
  "PAGE_BUDGET",
  "PAGE_UNTRACKED",
  "LAYOUT_UNAVAILABLE",
  "LESSON_UNTRACKED",
  "SPARSE_PAGE",
  "OVERFLOW",
  "PARAGRAPH_INDENT",
  "CONTENTS",
  "CONTENTS_LINK",
  "MIXED_CONTENTS",
  "LESSON_ORDER",
  "CHAPTER_BREAK",
  "NO_LINKS",
  "DETACHED_HEADING",
  "SHORT_OPENING",
  "STRANDED_WORKED",
  "BLOCK_SPLIT",
  "CLIPPED_BLOCK",
  "ISOLATED_CITATION",
  "THIN_BODY",
]);
const KNOWN_CODES = new Set([
  ...RESEARCH_CODES,
  ...CLAIM_LOCATION_CODES,
  ...EXERCISE_CODES,
  ...NUMERICAL_CODES,
  ...DIAGRAM_CODES,
  ...PRESENTATION_CODES,
  "INSPECTOR_UNAVAILABLE",
]);

export function delivery(
  status: string,
  study: Study | undefined,
  errors: Diagnostic[],
  warnings: Diagnostic[],
  math?: { checked: string[]; review: string[] },
) {
  const hasCode = (list: Diagnostic[], set: Set<string>) => list.some((d) => set.has(d.code));
  const inspected = !warnings.some((d) => d.code === "INSPECTOR_UNAVAILABLE");
  function check(set: Set<string>, applies = true, unavailableCodes?: Set<string>) {
    if (!applies) return "inapplicable";
    if (hasCode(errors, set)) return "failed";
    if (!inspected || !math) return "unavailable";
    if (unavailableCodes && hasCode(warnings, unavailableCodes)) return "unavailable";
    return hasCode(warnings, set) ? "warning" : "passed";
  }
  const unclassified = [...errors, ...warnings].filter((d) => !KNOWN_CODES.has(d.code));
  return {
    stage: status === "failed" ? "blocked" : status === "incomplete" ? "provisional" : "available",
    approval: "pending",
    checks: {
      research:
        study?.schemaVersion === 1
          ? "unavailable"
          : check(RESEARCH_CODES),
      claimLocations:
        study?.schemaVersion === 3 ? check(CLAIM_LOCATION_CODES) : "unavailable",
      exerciseStructure: check(EXERCISE_CODES, true, new Set(["EXERCISE_UNVERIFIED"])),
      numerical: check(
        NUMERICAL_CODES,
        !math || !!math.checked.length || hasCode(errors, NUMERICAL_CODES),
      ),
      symbolic: math?.review.length ? "pending" : "inapplicable",
      diagrams: check(DIAGRAM_CODES, !!study?.figures.length),
      presentation: check(PRESENTATION_CODES),
      beginnerWalkthrough: "pending",
      content: "pending",
      visual: "pending",
      independent: "pending",
    },
    ...(unclassified.length ? { unclassified } : {}),
  };
}
