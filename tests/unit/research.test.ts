import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateStudy, researchSummary, type Study } from "../../scripts/research/study.js";
const dir = "examples/learning/history";
function sample(): Study {
  return JSON.parse(readFileSync(dir + "/study.json", "utf8"));
}
const cases: [string, string, (s: Study) => void][] = [
  ["missing goal coverage", "COVERAGE", (s) => s.research!.questions.pop()],
  ["unknown question claim", "UNKNOWN", (s) => s.research!.questions[0].claims.push("ghost")],
  ["limited answer lacks gap", "GAP", (s) => delete s.research!.questions[1].gap],
  ["claim lacks question", "ORPHAN", (s) => s.research!.questions[1].claims.shift()],
  ["empty research record", "RESEARCH", (s) => delete s.research],
  ["unknown retained source", "UNKNOWN", (s) => s.research!.searches[0].kept.push("ghost")],
  ["unlogged source", "SEARCH", (s) => s.research!.searches.pop()],
  ["access date after research", "DATE", (s) => (s.sources[0].accessed = "2099-01-01")],
  ["missing passage note", "PASSAGE", (s) => delete s.claims[0].evidence[0].finding],
  ["objection alone", "SUPPORT", (s) => s.claims[2].evidence.shift()],
  ["no counterevidence", "COUNTERPOINT", (s) => s.claims[2].evidence.pop()],
  ["source only search conflict", "SOURCE_MODE", (s) => (s.sourceMode = "supplied")],
];
for (const [name, code, edit] of cases)
  test(name, () => {
    const s = sample();
    edit(s);
    assert.ok(validateStudy(s, dir).errors.some((e) => e.code === code));
  });
test("one review cited twice is one declared origin", () => {
  const s = sample();
  s.claims[2].evidence.push({ ...s.claims[2].evidence[0], locator: "another passage" });
  const claim = researchSummary(s).evidence?.find((x) => x.claim === "shock");
  assert.equal(claim?.supportingOrigins, 1);
  assert.equal(claim?.counterpoints, 1);
});
test("unresolved questions are incomplete", () => {
  const s = sample();
  s.research!.questions[1].status = "open";
  assert.equal(validateStudy(s, dir).warnings[0]?.code, "OPEN");
});
test("v1 compatibility reports absent research coverage", () => {
  const s = sample();
  s.schemaVersion = 1;
  delete s.research;
  assert.deepEqual(validateStudy(s, dir).errors, []);
  assert.equal(researchSummary(s).coverage, "unrecorded");
});
test("unavailable browsing can be reported without fabricating evidence", () => {
  const s = sample();
  s.sourceMode = "provisional";
  s.sources = [];
  s.claims = [];
  s.research!.searches = [];
  for (const q of s.research!.questions) {
    q.status = "open";
    q.claims = [];
    q.gap = "Offline";
    q.conclusion = "Unresolved";
  }
  const report = validateStudy(s, dir);
  assert.deepEqual(report.errors, []);
  assert.ok(report.warnings.some((w) => w.code === "PROVISIONAL"));
});
test("an answered question needs evidence beyond invented inputs", () => {
  const s = sample();
  s.claims[0].kind = "hypothetical";
  s.claims[0].evidence = [];
  assert.ok(validateStudy(s, dir).errors.some((e) => e.code === "SUPPORT"));
});
test("a deduction must explain the reasoning", () => {
  const root = "examples/learning/cache";
  const s: Study = JSON.parse(readFileSync(root + "/study.json", "utf8"));
  delete s.claims.find((c) => c.kind === "derived")!.reasoning;
  assert.ok(validateStudy(s, root).errors.some((e) => e.code === "REASONING"));
});
