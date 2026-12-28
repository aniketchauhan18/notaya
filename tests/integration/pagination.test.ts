import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, cpSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { stage } from "../../scripts/authoring/author.js";
import { buildExample, verifyGuide } from "../../scripts/verification/guide.js";
const skip = ["pdflatex", "pdftotext", "pdfinfo", "pdffonts", "pdftoppm"].some(
  (x) => spawnSync("which", [x]).status !== 0,
);
test(
  "compact overflow retries with dedicated contents and verifies the final PDF",
  { skip },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "compact-overflow-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const input = join(dir, "input"),
      staged = join(dir, "staged"),
      out = join(dir, "out");
    cpSync("examples/learning/tiles", input, { recursive: true });
    const yaml = join(input, "guide.yaml");
    const guide = parseYaml(readFileSync(yaml, "utf8"));
    guide.profile = "compact";
    guide.scope = (guide.scope + " ").repeat(27);
    guide.chapters.tiles.body = "Count one row and check the remaining rows."; // exercise the thin lesson advisory
    writeFileSync(yaml, stringifyYaml(guide));
    const warnings = stage(input, staged);
    assert.match(readFileSync(join(staged, "main.tex"), "utf8"), /\\shortcontents/);
    buildExample(staged, out, undefined, warnings);
    assert.match(readFileSync(join(out, "main.tex"), "utf8"), /\\tableofcontents/);
    const report = await verifyGuide(join(out, "study.json"), join(out, "main.pdf"));
    assert.equal(report.status, "passed", JSON.stringify(report.errors));
    assert.deepEqual(
      report.layout!.pages.map((p) => p.role),
      ["opening", "contents", "lesson", "answers"],
    );
    assert.ok(report.warnings.some((w) => w.code === "THIN_BODY"));
  },
);

for (const [profile, count] of [
  ["book", 2],
  ["textbook", 2],
  ["print", 2],
  ["mobile", 2],
  ["compact", 6],
  ["compact", 7],
] as const) {
  test(
    "chapter placement and multiple hints in " + profile + " with " + count + " chapters",
    { skip },
    (t) => {
      const dir = mkdtempSync(join(tmpdir(), "chapters-"));
      t.after(() => rmSync(dir, { recursive: true, force: true }));
      const input = join(dir, "input"),
        staged = join(dir, "staged"),
        out = join(dir, "out");
      cpSync("examples/learning/tiles", input, { recursive: true });
      const yaml = join(input, "guide.yaml");
      const guide = parseYaml(readFileSync(yaml, "utf8"));
      guide.profile = profile;
      for (let i = 2; i <= count; i++) {
        const c = structuredClone(guide.chapters.tiles);
        c.title = "Counting rows in rectangle " + i;
        c.body =
          "For rectangle " +
          i +
          ", count the first row and check the length of each remaining row.";
        c.concept += " " + i;
        c.claims[0].id += i;
        c.independent.solution = "There are seventeen occupied spaces.";
        guide.chapters["tiles" + i] = c;
      }
      writeFileSync(yaml, stringifyYaml(guide));
      stage(input, staged);
      buildExample(staged, out);
      const layout = readFileSync(join(out, "main.layout"), "utf8")
        .trim()
        .split("\n")
        .map((line) => line.split("|"));
      const lessons = layout.filter(([, , kind, id]) => kind === "lesson" && id in guide.chapters);
      assert.equal(lessons.length, count);
      const combined = profile === "compact" && count === 6;
      const contents = layout.filter(([, , kind, id]) =>
        combined ? kind === "contents-end" : kind === "page" && id === "contents",
      );
      assert.ok(contents.length);
      assert.equal(+lessons[0][0], +contents.at(-1)![0] + 1);
      if (["book", "print", "textbook"].includes(profile)) {
        assert.equal(new Set(lessons.map(([page]) => page)).size, count);
      }
      const starts = layout.filter(([, , kind]) => kind === "lesson").map(([, , , id]) => id);
      assert.deepEqual(starts, [...Object.keys(guide.chapters), "hints", "solutions"]);
      const text = execFileSync("pdftotext", [join(out, "main.pdf"), "-"], { encoding: "utf8" });
      assert.equal(text.match(/Hint Q\d+\./g)?.length, count);
    },
  );
}
