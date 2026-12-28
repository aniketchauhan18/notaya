import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stage } from "../../scripts/authoring/author.js";
import { validateStudy, type Study, type Diagnostic } from "../../scripts/research/study.js";
import { passages } from "../../scripts/research/passage.js";
test("authoring links evidence, prerequisites and changed-condition exercises", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "author-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, "guide");
  stage("examples/learning/tiles", root);
  const load = (): Study => JSON.parse(readFileSync(join(root, "study.json"), "utf8"));
  assert.deepEqual(validateStudy(load(), root).errors, []);
  const cases: [string, (s: Study) => unknown][] = [
    ["ACCESS", (s) => (s.sources[0].quality!.access = "unavailable")],
    ["TRANSFER", (s) => delete s.exercises[2].change],
    ["GUIDANCE", (s) => delete s.exercises[1].hint],
    ["FOUNDATIONS", (s) => delete s.concepts[0].definition],
    ["DUPLICATE_TASK", (s) => (s.exercises[2].prompt = s.exercises[0].prompt)],
    ["CALCULATION", (s) => (s.calculations![0].expression = "3*7-1")],
  ];
  for (const [code, breakIt] of cases) {
    const s = load();
    breakIt(s);
    assert.ok(
      validateStudy(s, root).errors.some((e) => e.code === code),
      code,
    );
  }
  const tex = readFileSync(join(root, "main.tex"), "utf8");
  const issues: Diagnostic[] = [];
  passages(load(), tex.replace("\\cite{notes}", "\\cite{other}"), tex, issues);
  assert.ok(issues.some((i) => i.code === "CLAIM_CITATION"));
});

for (const name of ["history", "cache"])
  test(name + " v3 catches a citation removed from its claim", () => {
    const root = "examples/learning/" + name;
    const s = validateStudy(JSON.parse(readFileSync(root + "/study.json", "utf8")), root).study!;
    assert.equal(s.schemaVersion, 3);
    const tex = readFileSync(root + "/main.tex", "utf8");
    const issues: Diagnostic[] = [];
    passages(s, tex.replace(/\\cite\{[^}]+\}/, ""), tex, issues);
    assert.ok(issues.some((e) => e.code === "CLAIM_CITATION"));
  });
