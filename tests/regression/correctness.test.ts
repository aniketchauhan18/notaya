import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateMath, compute, checkEquations } from "../../scripts/verification/calculation.js";
import type { Diagnostic } from "../../scripts/research/study.js";
test("restricted calculations, units, percentages and rounding", () => {
  assert.equal(evaluateMath("4+0.7(10)").toString(), "11");
  assert.equal(evaluateMath("2^3+25%*x", { x: "8" }).toString(), "10");
  const base = { id: "time", expression: "1/3", expected: "333.33", section: "intro" };
  assert.equal(compute({ ...base, from: "s", unit: "ms", places: 2 }).toString(), "333.33");
  for (const expr of ["1/0", "3+", "process.exit()", "2^999999", "1 2", "NaN"])
    assert.throws(() => evaluateMath(expr));
  assert.throws(() => compute({ ...base, from: "s", unit: "m" }));
});
test("incorrect printed cache cost and reversed comparisons block verification", () => {
  const errors: Diagnostic[] = [];
  const r = checkEquations("$4+0.7(10)=12$ $5<4$ $5>4$ $x=11$", "", [], errors);
  assert.deepEqual(
    errors.map((e) => e.code),
    ["ARITHMETIC", "ARITHMETIC"],
  );
  assert.deepEqual(r.review, ["x=11"]);
});
