import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, cpSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { stage } from "../../scripts/authoring/author.js";
import {
  buildExample,
  exerciseTextMatches,
  verifyGuide,
} from "../../scripts/verification/guide.js";
const skip = ["pdflatex", "pdftotext", "pdfinfo", "pdffonts", "pdftoppm"].some(
  (x) => spawnSync("which", [x]).status !== 0,
);
test(
  "bad answer in a freshly compiled guide fails",
  { skip: skip || !existsSync("assets/fonts/Caveat.ttf") },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "wrong-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const src = join(dir, "src"),
      out = join(dir, "out");
    cpSync("examples/learning/cache", src, { recursive: true });
    const file = join(src, "main.tex");
    writeFileSync(file, readFileSync(file, "utf8").replace("4+0.7(10)=11", "4+0.7(10)=12"));
    buildExample(src, out);
    const result = await verifyGuide(join(out, "study.json"), join(out, "main.pdf"));
    assert.equal(result.delivery.stage, "blocked");
    assert.ok(result.errors.some((e) => e.code === "ARITHMETIC"));
  },
);
test("swapping Q1 and Q2 answer text in staged TeX fails verification", { skip }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "swap-tiles-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const staged = join(dir, "staged"),
    edited = join(dir, "edited"),
    out = join(dir, "out");
  stage("examples/learning/tiles", staged);
  cpSync(staged, edited, { recursive: true });
  const texPath = join(edited, "main.tex");
  const tex = readFileSync(texPath, "utf8")
    .replace("There are twelve tiles.", "__TMP_ANSWER__")
    .replace("There are ten tiles.", "There are twelve tiles.")
    .replace("__TMP_ANSWER__", "There are ten tiles.");
  writeFileSync(texPath, tex);
  buildExample(edited, out);
  const result = await verifyGuide(join(out, "study.json"), join(out, "main.pdf"));
  assert.equal(result.status, "failed");
  assert.equal(result.delivery.stage, "blocked");
  assert.ok(
    result.errors.some((e) => e.code === "EXERCISE_TEXT" && e.path === "tiles-worked"),
    JSON.stringify(result.errors),
  );
  assert.ok(
    result.errors.some((e) => e.code === "EXERCISE_TEXT" && e.path === "tiles-guided"),
    JSON.stringify(result.errors),
  );
});
test(
  "swapping two plain-text solutions on the same page fails even when missing answer appears in another rationale",
  { skip },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "swap-same-page-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const src = join(dir, "src"),
      staged = join(dir, "staged"),
      edited = join(dir, "edited"),
      out = join(dir, "out");
    cpSync("examples/learning/tiles", src, { recursive: true });
    const yamlPath = join(src, "guide.yaml");
    const yaml = readFileSync(yamlPath, "utf8")
      .replace(/calculations:[\s\S]*?chapters:/, "chapters:")
      .replace("There are ten tiles.", "Ten tiles fill two rows.")
      .replace(
        "Three sixes give eighteen spaces. Subtract the empty one.",
        "Three sixes give eighteen spaces. Subtract the empty one (unlike Ten tiles fill two rows).",
      )
      .replace("There are @value(occupied) occupied spaces.", "Seventeen spaces are occupied.");
    writeFileSync(yamlPath, yaml);
    stage(src, staged);
    cpSync(staged, edited, { recursive: true });
    const texPath = join(edited, "main.tex");
    const tex = readFileSync(texPath, "utf8")
      .replace(
        /\\nyanswer\{tiles-guided-answer\}\{Q2\.\}\{Ten tiles fill two rows\.\}/,
        "\\nyanswer{tiles-guided-answer}{Q2.}{Seventeen spaces are occupied.}",
      )
      .replace(
        /\\nyanswer\{tiles-independent-answer\}\{Q3\.\}\{Seventeen spaces are occupied\.\}/,
        "\\nyanswer{tiles-independent-answer}{Q3.}{Ten tiles fill two rows.}",
      );
    writeFileSync(texPath, tex);
    buildExample(edited, out);
    const result = await verifyGuide(join(out, "study.json"), join(out, "main.pdf"));
    assert.equal(result.status, "failed");
    assert.equal(result.delivery.stage, "blocked");
    assert.ok(
      result.errors.some((e) => e.code === "EXERCISE_TEXT" && e.path === "tiles-guided"),
      JSON.stringify(result.errors),
    );
    assert.ok(
      result.errors.some((e) => e.code === "EXERCISE_TEXT" && e.path === "tiles-independent"),
      JSON.stringify(result.errors),
    );
  },
);
test("changing worked solution 12 to 112 in TeX fails verification", { skip }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "wrong-112-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const src = join(dir, "src"),
    staged = join(dir, "staged"),
    edited = join(dir, "edited"),
    out = join(dir, "out");
  cpSync("examples/learning/tiles", src, { recursive: true });
  const yamlPath = join(src, "guide.yaml");
  writeFileSync(
    yamlPath,
    readFileSync(yamlPath, "utf8").replace("There are twelve tiles.", '"12"'),
  );
  stage(src, staged);
  cpSync(staged, edited, { recursive: true });
  const texPath = join(edited, "main.tex");
  writeFileSync(
    texPath,
    readFileSync(texPath, "utf8").replace(
      /\\nyanswer\{tiles-worked-answer\}\{Q1\.\}\{12\}/,
      "\\nyanswer{tiles-worked-answer}{Q1.}{112}",
    ),
  );
  buildExample(edited, out);
  const result = await verifyGuide(join(out, "study.json"), join(out, "main.pdf"));
  assert.equal(result.status, "failed");
  assert.equal(result.delivery.stage, "blocked");
  assert.ok(
    result.errors.some((e) => e.code === "EXERCISE_TEXT" && e.path === "tiles-worked"),
    JSON.stringify(result.errors),
  );
});
test("complete span comparison rejects numeric, sign, unit and case mismatches", () => {
  const calcs = [
    {
      id: "occupied",
      section: "tiles",
      expression: "3*6-1",
      expected: "17",
      answer: "tiles-independent-answer",
    },
  ];
  assert.equal(exerciseTextMatches("112", "12", "solution"), false);
  assert.equal(exerciseTextMatches("-12", "12", "solution"), false);
  assert.equal(exerciseTextMatches("12.5", "12", "solution"), false);
  assert.equal(exerciseTextMatches("12 kg", "12", "solution"), false);
  assert.equal(exerciseTextMatches("nodeA", "nodea", "solution"), false);
  assert.equal(exerciseTextMatches("12", "`~12`", "solution"), false);
  assert.equal(exerciseTextMatches("~12", "`~12`", "solution"), true);
  assert.equal(exerciseTextMatches("HOME", "`$HOME`", "solution"), false);
  assert.equal(exerciseTextMatches("$HOME", "`$HOME`", "solution"), true);
  assert.equal(exerciseTextMatches("234", "`2*3*4`", "solution"), false);
  assert.equal(exerciseTextMatches("234", "2\\*3\\*4", "solution"), false);
  assert.equal(exerciseTextMatches("2*3*4", "`2*3*4`", "solution"), true);
  assert.equal(
    exerciseTextMatches("@value(occupied)", "`@value(occupied)`", "solution", calcs),
    true,
  );
  assert.equal(exerciseTextMatches("17", "`@value(occupied)`", "solution", calcs), false);
  assert.equal(exerciseTextMatches("17", "@value(occupied)", "solution", calcs), true);
  assert.equal(exerciseTextMatches("C:\\temp\\file", "`C:\\temp\\file`", "solution"), true);
  assert.equal(exerciseTextMatches("Run a*b then c~d.", "Run `a*b` then `c~d`.", "solution"), true);
  assert.equal(exerciseTextMatches("−12", "-12", "solution"), true);
  assert.equal(
    exerciseTextMatches(
      "There are\n17   occupied spaces.",
      "There are 17 occupied spaces.",
      "solution",
    ),
    true,
  );
  assert.equal(exerciseTextMatches("How many tiles?", "How many tiles", "prompt"), true);
  assert.equal(exerciseTextMatches("12", "12", "solution"), true);
});
