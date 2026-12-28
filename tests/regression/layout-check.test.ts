import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PNG } from "pngjs";
import { buildPdf, notesStyle } from "../../scripts/pdf/build-pdf.js";
import { checkLayout, navigation, occupied } from "../../scripts/pdf/layout-check.js";
const empty = { sections: [], figures: [], exercises: [] };
test("coverage gaps and overlapping intervals", () => {
  assert.equal(
    occupied(
      [
        [-20, 30],
        [20, 45],
        [60, 110],
      ],
      0,
      100,
    ),
    85,
  );
  assert.equal(checkLayout("", "", empty, new Map()).findings[0].severity, "unavailable");
});
const skip = ["pdflatex", "pdftotext"].some(
  (tool) => spawnSync("sh", ["-c", "command -v " + tool]).status !== 0,
);
for (const mode of ["short", "long", "broken"])
  test("book layout " + mode, { skip }, async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "book-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const base = join(dir, "main");
    const fixture = "tests/fixtures/typography/";
    const grid = new PNG({ width: 160, height: 120 });
    for (let y = 0; y < 120; y++)
      for (let x = 0; x < 160; x++)
        grid.data.writeUInt32BE(
          x % 40 < 2 || y % 40 < 2 ? 0x000000ff : 0xbbddffff,
          4 * (160 * y + x),
        );
    writeFileSync(join(dir, "grid.png"), PNG.sync.write(grid));
    copyFileSync(fixture + "long.tex", join(dir, "long.tex"));
    let src = readFileSync(fixture + "main.tex", "utf8");
    if (mode === "long") src = "\\def\\longcontents{}" + src;
    if (mode === "broken") {
      writeFileSync(
        join(dir, "notaya.sty"),
        readFileSync(notesStyle, "utf8").replace(
          "justification=centering,margin=0pt",
          "justification=raggedright,margin=4mm",
        ),
      );
      src = src.replace("Count the first", "\\setlength{\\parindent}{1.35em}Count the first");
    }
    writeFileSync(base + ".tex", src);
    buildPdf(base + ".tex");
    const xml = execFileSync("pdftotext", ["-bbox-layout", base + ".pdf", "-"], {
      encoding: "utf8",
    });
    const raw = readFileSync(base + ".layout", "utf8");
    const check = (s: string) =>
      checkLayout(
        xml,
        s,
        empty,
        new Map([
          ["first", 0.75],
          ["second", 0.75],
        ]),
      );
    const result = check(raw);
    const toc = readFileSync(base + ".toc", "utf8");
    const pdf = readFileSync(base + ".pdf");
    await navigation(pdf, toc, result);
    const codes = result.findings.map((f) => f.code);
    if (mode === "broken") {
      assert.ok(codes.includes("CAPTION_AXIS"), JSON.stringify(codes));
      assert.ok(codes.includes("PARAGRAPH_INDENT"), JSON.stringify(codes));
      return;
    }
    assert.deepEqual(
      result.findings.filter((f) => f.severity !== "review"),
      [],
    );
    assert.equal(
      result.summary.filter((p) => p.role === "contents").length,
      mode === "long" ? 2 : 1,
    );
    assert.equal(result.marks.filter((m) => m.kind === "image-left").length, 2);
    for (const id of ["first", "second"]) {
      const markers = result.marks.filter((m) => m.id === id);
      assert.deepEqual(
        markers.map((m) => m.kind),
        ["image-left", "image-right", "caption-start", "caption-end"],
      );
      assert.equal(new Set(markers.map((m) => m.page)).size, 1);
      assert.equal(readFileSync(base + ".aux", "utf8").split("\\newlabel{" + id + "}").length, 2);
    }
    assert.ok(
      check(raw.replace("|page|lesson", "|page|contents")).findings.some(
        (f) => f.code === "MIXED_CONTENTS",
      ),
    );
    assert.ok(
      check(raw.replace("|caption-end|first", "|missing|first")).findings.some(
        (f) => f.code === "DETACHED_CAPTION",
      ),
    );
    await navigation(pdf, toc.replace("section.1", "section.2"), result);
    assert.ok(result.findings.some((f) => f.code === "CONTENTS_LINK"));
  });

test("detects stranded worked prompt and distinguishes complete one-line hint from detached heading", () => {
  const xml = `
    <page width="595" height="842">
      <line xMin="62" yMin="700" xMax="300" yMax="714"><word xMin="62" yMin="700" xMax="300" yMax="714">Worked prompt line.</word></line>
    </page>
    <page width="595" height="842">
      <line xMin="62" yMin="100" xMax="300" yMax="114"><word xMin="62" yMin="100" xMax="300" yMax="114">Answer line.</word></line>
      <line xMin="62" yMin="200" xMax="120" yMax="214"><word xMin="62" yMin="200" xMax="120" yMax="214">Hints</word></line>
      <line xMin="62" yMin="220" xMax="260" yMax="234"><word xMin="62" yMin="220" xMax="260" yMax="234">Hint Q2. Add five twice.</word></line>
    </page>
    <page width="595" height="842">
      <line xMin="62" yMin="100" xMax="150" yMax="114"><word xMin="62" yMin="100" xMax="150" yMax="114">Empty</word></line>
    </page>
  `;
  const layout = [
    "1|1|page|lesson|4063232|45875200",
    "1|1|exercise|q1-worked|4063232|9300000",
    "2|2|page|lesson|4063232|45875200",
    "2|2|exercise|q1-worked-answer|4063232|48000000",
    "2|2|lesson|hints|4063232|42000000",
    "3|3|page|lesson|4063232|45875200",
    "3|3|lesson|empty-hints|4063232|40000000",
  ].join("\n");
  const result = checkLayout(
    xml,
    layout,
    {
      sections: [
        { id: "hints", steps: [{ action: "teach", concept: "c" }] },
        { id: "empty-hints", steps: [{ action: "teach", concept: "c" }] },
      ],
      figures: [],
      exercises: [
        {
          id: "q1-worked",
          goal: "g",
          kind: "worked",
          answer: "q1-worked-answer",
          rationale: "r",
          mistake: "m",
        },
      ],
    },
    new Map(),
  );
  const codes = result.findings.map((f) => `${f.code}:${f.object}`);
  assert.ok(codes.includes("STRANDED_WORKED:q1-worked"), JSON.stringify(codes));
  assert.ok(!codes.includes("SHORT_OPENING:hints"), JSON.stringify(codes));
  assert.ok(codes.includes("DETACHED_HEADING:empty-hints"), JSON.stringify(codes));
});

test(
  "small figures fit in remaining space and wide figures move with wrapped captions",
  { skip },
  (t) => {
    const dir = mkdtempSync(join(tmpdir(), "notaya-figures-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const grid = new PNG({ width: 320, height: 160 });
    grid.data.fill(255);
    writeFileSync(join(dir, "grid.png"), PNG.sync.write(grid));
    const base = join(dir, "main");
    writeFileSync(
      base + ".tex",
      String.raw`\documentclass[12pt,a4paper]{article}
\usepackage{notaya}
\begin{document}
\noindent\rule{1pt}{.70\textheight}\par
\studyfigure[.18\linewidth]{small}{grid.png}{Small grid.}
\studyfigure[\linewidth]{wide}{grid.png}{A wide grid with a caption that spans more than one line so the figure and the complete explanation must move to the next page together.}
\end{document}`,
    );
    buildPdf(base + ".tex");
    const raw = readFileSync(base + ".layout", "utf8");
    for (const [id, page] of [
      ["small", 1],
      ["wide", 2],
    ]) {
      const marks = raw.split("\n").filter((line) => line.includes("|" + id + "|"));
      assert.equal(marks.length, 4);
      assert.ok(
        marks.every((m) => m.startsWith(page + "|")),
        raw,
      );
    }
  },
);

test("generated chapters must start after compact contents and respect profile breaks", () => {
  const xml = '<page width="595" height="842"></page>'.repeat(3);
  const raw = [
    "1|1|contents-list|opening|4102295|44000000",
    "1|1|page|opening|0|55380990",
    "2|2|contents-end|opening|4102295|45000000",
    "2|2|lesson|first|4102295|43000000",
    "2|2|page|lesson|0|55380990",
    "3|3|exercise|practice|4102295|41000000",
    "3|3|lesson|second|4102295|40000000",
    "3|3|lesson|hints|4102295|30000000",
    "3|3|page|lesson|0|55380990",
  ].join("\n");
  const sections = ["first", "second"].map((id) => ({ id, steps: [] }));
  const check = (profile: "compact" | "print", generated = true) =>
    checkLayout(xml, raw, { ...empty, sections, profile }, new Map(), generated)
      .findings.filter((f) => ["CHAPTER_BREAK", "LESSON_ORDER"].includes(f.code))
      .map((f) => [f.code, f.object])
      .sort();
  assert.deepEqual(check("compact"), [["LESSON_ORDER", "first"]]);
  assert.deepEqual(check("print", false), [["LESSON_ORDER", "first"]]);
  assert.deepEqual(check("print"), [
    ["CHAPTER_BREAK", "second"],
    ["LESSON_ORDER", "first"],
  ]);
});
