import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateStudy, type Study } from "../../scripts/research/study.js";
const dir = "examples/learning/cache";
const sample = (): Study => JSON.parse(readFileSync(dir + "/study.json", "utf8"));
for (const name of ["cache", "history"])
  test(name + " record passes", () => {
    const path = "examples/learning/" + name;
    assert.deepEqual(
      validateStudy(JSON.parse(readFileSync(path + "/study.json", "utf8")), path).errors,
      [],
    );
  });
const cases: [string, string, (s: Study) => void][] = [
  ["unsupported version", "SCHEMA", (s) => Object.assign(s, { schemaVersion: 999 })],
  ["duplicate key", "DUPLICATE", (s) => s.concepts.push(s.concepts[0])],
  ["dependency missing", "UNKNOWN", (s) => (s.concepts[1].requires = ["ghost"])],
  ["direct cycle", "CYCLE", (s) => (s.concepts[0].requires = ["copy"])],
  ["dependency cycle", "CYCLE", (s) => (s.concepts[0].requires = ["average"])],
  ["claim cycle", "CYCLE", (s) => (s.claims[3].inputs = ["threshold"])],
  [
    "order within section",
    "ORDER",
    (s) => s.sections[0].steps.unshift({ action: "use", concept: "copy" }),
  ],
  ["order across sections", "ORDER", (s) => s.sections.reverse()],
  ["assumed nonroot", "ASSUMED", (s) => (s.concepts[1].assumed = true)],
  ["missing exercise", "EXERCISE", (s) => s.exercises.pop()],
  ["blank answer", "SCHEMA", (s) => (s.exercises[0].answer = " ")],
  ["same answer", "DUPLICATE", (s) => (s.exercises[0].answer = s.exercises[0].id)],
  ["no citation", "EVIDENCE", (s) => (s.claims[0].evidence = [])],
  ["missing source", "UNKNOWN", (s) => (s.sources = [])],
  ["empty locator", "SCHEMA", (s) => (s.claims[0].evidence[0].locator = " ")],
  ["derived without inputs", "INPUTS", (s) => (s.claims[3].inputs = [])],
  ["disputed without limit", "LIMIT", (s) => (s.claims[0].kind = "contested")],
  ["source only", "SOURCE_MODE", (s) => (s.sourceMode = "supplied")],
  [
    "path traversal",
    "FILE",
    (s) => (s.figures[0].spec = "../../diagrams/architecture/cache.spec.json"),
  ],
  ["missing export", "EXPORTS", (s) => (s.figures[0].exports = ["png"])],
];
for (const [name, code, change] of cases)
  test(name, () => {
    const value = sample();
    change(value);
    const { errors } = validateStudy(value, dir);
    assert.ok(
      errors.some((d) => d.code === code),
      JSON.stringify(errors),
    );
  });
