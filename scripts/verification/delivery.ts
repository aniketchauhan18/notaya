import type { Study, Diagnostic } from "../research/study.js";
export function delivery(
  status: string,
  study: Study | undefined,
  errors: Diagnostic[],
  warnings: Diagnostic[],
  math?: { checked: string[]; review: string[] },
) {
  const codes = (list: Diagnostic[], pattern: RegExp) => list.some((d) => pattern.test(d.code));
  const inspected = !codes(warnings, /INSPECTOR_UNAVAILABLE/);
  function check(pattern: RegExp, applies = true) {
    if (!applies) return "inapplicable";
    if (codes(errors, pattern)) return "failed";
    if (!inspected || !math) return "unavailable";
    return codes(warnings, pattern) ? "warning" : "passed";
  }
  return {
    stage: status === "failed" ? "blocked" : status === "incomplete" ? "provisional" : "available",
    approval: "pending",
    checks: {
      research:
        study?.schemaVersion === 1
          ? "unavailable"
          : check(/CITATION|CLAIM|GAP|EVIDENCE|OPEN|PROVISIONAL|SOURCE|PASSAGE|ACCESS|QUALITY/),
      claimLocations:
        study?.schemaVersion === 3 ? check(/CLAIM_TEXT|CLAIM_CITATION/) : "unavailable",
      exerciseStructure: check(/LABEL|EXERCISE|ANSWER|TRANSFER|GUIDANCE|SOLUTION/),
      numerical: check(
        /ARITHMETIC|PRINTED_VALUE|CALCULATION/,
        !math || !!math.checked.length || codes(errors, /ARITHMETIC|CALCULATION|PRINTED_VALUE/),
      ),
      symbolic: math?.review.length ? "pending" : "inapplicable",
      diagrams: check(/FIGURE|DIAGRAM|CAPTION/, !!study?.figures.length),
      presentation: check(
        /PDF|MEASURE|HEADER|FONT|PROFILE|FOLIO|CAPTION|LAYOUT|PAGE|OVERFLOW|INDENT|CONTENTS|HEADING|LINK|CLIPPED/,
      ),
      beginnerWalkthrough: "pending",
      content: "pending",
      visual: "pending",
      independent: "pending",
    },
  };
}
