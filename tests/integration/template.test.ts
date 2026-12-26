import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildPdf } from "../../scripts/pdf/build-pdf.js";
import { inspectTypography } from "../../scripts/pdf/typography.js";

const style = readFileSync("assets/latex/notaya.sty", "utf8");
test(
  "short and wrapped figure captions share the page centre",
  {
    skip: ["pdflatex", "pdftotext"].some(
      (cmd) => spawnSync(cmd, [cmd === "pdflatex" ? "--version" : "-v"]).status !== 0,
    ),
  },
  (t) => {
    const dir = mkdtempSync(join(tmpdir(), "notaya-captions-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, "captions.tex");
    writeFileSync(
      file,
      [
        "\\documentclass[12pt,a4paper]{article}\\usepackage{notaya}",
        "\\begin{document}\\pagestyle{empty}",
        "\\begin{figure}[ht]\\centering\\rule{5cm}{1cm}\\caption{Short caption.}\\end{figure}",
        "\\begin{figure}[ht]\\centering\\rule{5cm}{1cm}",
        "\\caption{A longer caption explains the two paths through the diagram and wraps onto a second line so that we can check both lines.}\\end{figure}",
        "\\end{document}",
      ].join("\n"),
    );
    buildPdf(file);
    const layout = execFileSync("pdftotext", ["-bbox-layout", join(dir, "captions.pdf"), "-"], {
      encoding: "utf8",
    });
    const width = Number(/<page width="([\d.]+)"/.exec(layout)?.[1]);
    const lines = [...layout.matchAll(/<line xMin="([\d.]+)"[^>]*xMax="([\d.]+)"/g)];
    assert.ok(lines.length >= 3, "Expected at least one wrapped caption");
    for (const [, left, right] of lines)
      assert.ok(Math.abs((Number(left) + Number(right) - width) / 2) < 1, "Caption off centre");
  },
);
test("template and pilots share the print style", () => {
  for (const file of [
    "assets/latex/notes-template.tex",
    "examples/learning/cache/main.tex",
    "examples/learning/history/main.tex",
  ]) {
    const tex = readFileSync(file, "utf8");
    assert.match(tex, /\\usepackage\{notaya\}/);
    assert.match(tex, /\\notesinfo\{/);
    assert.doesNotMatch(tex, /\\usepackage.*\{geometry\}/);
  }
});

test("shared code blocks use listings and filename header", () => {
  assert.match(style, /lstdefinelanguage\{TypeScript\}/);
  assert.match(style, /codeheader/);
  assert.doesNotMatch(style, /\\(?:usepackage|RequirePackage)\{minted\}/);
});

const fonts =
  "name type encoding emb sub uni object ID\n---\nExample Type 1 Custom yes yes yes 12 0";
const page = (line: string, left = 65) =>
  '<page width="595" height="842"><line xMin="' +
  left +
  '" yMin="70" xMax="520" yMax="85">' +
  line
    .split(" ")
    .map((w) => '<word xMin="0">' + w + "</word>")
    .join("") +
  "</line></page>";

test("PDF text measurements distinguish page edges, lone citations and missing fonts", () => {
  const { warnings, metrics } = inspectTypography(
    page("A sentence with a citation stays together [3].") + page("[4].", 10),
    fonts.replace("yes", "no"),
  );
  assert.equal(metrics.pages, 2);
  assert.equal(metrics.embeddedFonts, 0);
  assert.equal(metrics.minimumTextInsetMm, 3.5);
  assert.deepEqual(
    warnings.map((w) => [w.code, w.path]),
    [
      ["ISOLATED_CITATION", "2"],
      ["PAGE_EDGE", "2"],
      ["FONT", "Example"],
    ],
  );
});
test("short lines do not dilute the measured prose width", () => {
  const long = Array(15).fill("longword").join(" ");
  const { metrics, warnings } = inspectTypography(page("Heading") + page(long).repeat(10), fonts);
  assert.equal(metrics.medianFullLineCharacters, long.length);
  assert.equal(metrics.sampledLines, 10);
  assert.equal(warnings[0].code, "MEASURE");
});
test("missing inspection data cannot imply a clean page", () => {
  assert.throws(() => inspectTypography("", fonts), /text bounds/);
  assert.throws(() => inspectTypography(page("Body"), ""), /font resources/);
});
