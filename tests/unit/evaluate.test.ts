import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate, type Evaluation } from "../../scripts/verification/evaluate.js";
function fixture() {
  const runs: Evaluation[] = [];
  for (const trial of ["A", "B", "C", "D", "E", "F", "G", "H", "I"] as const)
    for (const version of ["baseline", "candidate"] as const)
      for (let attempt = 1; attempt <= ("AD".includes(trial) ? 3 : 1); attempt++) {
        const d = { score: 2 as const, evidence: "fixture" };
        runs.push({
          trial,
          version,
          attempt,
          commit: version,
          model: "test",
          access: "test",
          host: "test",
          artifacts: "fixture",
          date: "2026-12-26",
          reviewer: "test",
          routePassed: true,
          criticalDefects: [],
          machinePassed: true,
          pagesReviewed: "all",
          scores: { foundations: d, research: d, reasoning: d, practice: d, figures: d, pdf: d },
        });
      }
  return runs;
}
test("empty results cannot release", () => assert.equal(evaluate([]).missing.length, 26));
test("all matched passing reviews meet threshold", () =>
  assert.equal(evaluate(fixture()).status, "ready"));
test("one failed pilot attempt blocks release", () => {
  const runs = fixture();
  runs[3].scores!.reasoning = { score: 1, evidence: "missing step" };
  assert.equal(evaluate(runs).status, "blocked");
});
test("a critical defect outweighs full scores", () => {
  const runs = fixture();
  runs.at(-1)!.criticalDefects.push("fabricated source");
  assert.equal(evaluate(runs).status, "blocked");
});
test("extended trials have independent requirements", () => {
  assert.equal(evaluate([], true).missing.length, 28);
  assert.throws(() => evaluate(fixture(), true), /suite/);
});
