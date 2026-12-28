import { test } from "node:test";
import assert from "node:assert/strict";
import { delivery } from "../../scripts/verification/delivery.js";
import type { Study } from "../../scripts/research/study.js";

const studyV3 = { schemaVersion: 3, figures: [] } as unknown as Study;
const math = { checked: [], review: [] };

test("delivery maps SHORT_OPENING alone to presentation warning and keeps research passed", () => {
  const result = delivery(
    "passed",
    studyV3,
    [],
    [{ code: "SHORT_OPENING", path: "hints", message: "Check the page break after this heading." }],
    math,
  );
  assert.equal(result.stage, "available");
  assert.equal(result.checks.presentation, "warning");
  assert.equal(result.checks.research, "passed");
});

test("delivery maps OPEN alone to research warning and provisional stage", () => {
  const result = delivery(
    "incomplete",
    studyV3,
    [],
    [{ code: "OPEN", path: "g1", message: "Open research question" }],
    math,
  );
  assert.equal(result.stage, "provisional");
  assert.equal(result.checks.research, "warning");
  assert.equal(result.checks.presentation, "passed");
});

test("delivery maps SHORT_OPENING and OPEN together to their respective checks", () => {
  const result = delivery(
    "incomplete",
    studyV3,
    [],
    [
      { code: "SHORT_OPENING", path: "hints", message: "Check the page break after this heading." },
      { code: "OPEN", path: "g1", message: "Open research question" },
    ],
    math,
  );
  assert.equal(result.stage, "provisional");
  assert.equal(result.checks.presentation, "warning");
  assert.equal(result.checks.research, "warning");
});

test("delivery marks exerciseStructure failed on EXERCISE_TEXT mismatch", () => {
  const result = delivery(
    "failed",
    studyV3,
    [
      {
        code: "EXERCISE_TEXT",
        path: "q1",
        message: "Printed solution on page 3 does not match record",
      },
    ],
    [],
    math,
  );
  assert.equal(result.stage, "blocked");
  assert.equal(result.checks.exerciseStructure, "failed");
});

test("delivery marks checks unavailable on INSPECTOR_UNAVAILABLE and exerciseStructure unavailable on EXERCISE_UNVERIFIED", () => {
  const noInspector = delivery(
    "incomplete",
    studyV3,
    [],
    [{ code: "INSPECTOR_UNAVAILABLE", path: "main.pdf", message: "pdftotext missing" }],
    math,
  );
  assert.equal(noInspector.stage, "provisional");
  assert.equal(noInspector.checks.presentation, "unavailable");
  assert.equal(noInspector.checks.research, "unavailable");

  const unverifiedExercise = delivery(
    "incomplete",
    studyV3,
    [],
    [{ code: "EXERCISE_UNVERIFIED", path: "q1", message: "Boundaries could not be resolved" }],
    math,
  );
  assert.equal(unverifiedExercise.stage, "provisional");
  assert.equal(unverifiedExercise.checks.exerciseStructure, "unavailable");
  assert.equal(unverifiedExercise.checks.presentation, "passed");
});

test("delivery marks provisional guide as provisional stage with research warning", () => {
  const result = delivery(
    "incomplete",
    studyV3,
    [],
    [{ code: "PROVISIONAL", path: "sourceMode", message: "Research incomplete" }],
    math,
  );
  assert.equal(result.stage, "provisional");
  assert.equal(result.checks.research, "warning");
  assert.equal(result.checks.presentation, "passed");
});
