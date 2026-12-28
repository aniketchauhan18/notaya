import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  codeBlock,
  escapeTex,
  guideQuality,
  richBlocks,
  richText,
  shortTitle,
  tableBlock,
} from "../../scripts/authoring/author.js";
import { profileStyle } from "../../scripts/pdf/profiles.js";
import { notesStyle } from "../../scripts/pdf/build-pdf.js";

test("rich text escapes hostile TeX and prints it as text", () => {
  const out = richText("Run \\input{/etc/passwd} and \\write18{rm} now", "body");
  assert.match(out, /\\textbackslash\{\}input/);
  assert.doesNotMatch(out, /(?<!textbackslash\{\})\\input/);
});

test("rich text markup: code, bold, italic, maths, lists and fences", () => {
  assert.match(richText("`addi x5, x0, 7` sets **x5** to *seven*"), /\\texttt\{addi x5, x0, 7\}/);
  assert.match(richText("**bold** and *italic*"), /\\textbf\{bold\} and \\emph\{italic\}/);
  assert.equal(richText("$x + 4 \\leq 10$"), "$x + 4 \\leq 10$");
  const blocks = richBlocks("- one\n- two\n\n1. first\n2. second\n\n```riscv\nadd x6, x5, x5\n```");
  assert.match(blocks[0], /begin\{itemize\}/);
  assert.match(blocks[1], /begin\{enumerate\}/);
  assert.match(blocks[2], /language=riscv/);
  assert.throws(() => richBlocks("```riscv\nadd x6, x5, x5"), /Unclosed code fence/);
  assert.throws(() => richText("`unclosed"), /Unbalanced markup/);
});

test("maths allow-list rejects dangerous and unknown commands", () => {
  for (const bad of [
    "$\\input{x}$",
    "$\\def\\x{1}$",
    "$\\csname x\\endcsname$",
    "$\\catcode`\\@=11$",
    "$\\unknowncmd$",
  ])
    assert.throws(() => richText(bad, "body"), /not allowed|Unsupported/, bad);
  assert.equal(richText("$\\frac{1}{2} + \\sqrt{x}$"), "$\\frac{1}{2} + \\sqrt{x}$");
});

test("unicode maps to LaTeX and unsupported characters name the field", () => {
  assert.equal(escapeTex("a → b ≤ c × d − e"), "a $\\rightarrow$ b $\\leq$ c $\\times$ d $-$ e");
  assert.equal(escapeTex("'quoted' and \"double\""), "`quoted' and ``double''");
  assert.throws(
    () => escapeTex("snowman ☃", "chapters.tiles.body"),
    /Unsupported character.*chapters\.tiles\.body/,
  );
});

test("code blocks reject an embedded listing end and use Plan D style", () => {
  assert.throws(
    () => codeBlock("text", "x\n\\end{lstlisting}", "body"),
    /cannot be typeset safely/,
  );
  const long = codeBlock(
    "riscv",
    Array.from({ length: 8 }, (_, i) => "add x" + i + ", x5, x5").join("\n"),
    "body",
  );
  assert.match(long, /style=notaya/);
  const short = codeBlock("riscv", "add x6, x5, x5", "body", "Double it", "double.s");
  assert.match(short, /style=notaya/);
  assert.match(short, /codeheader\{double\.s\}/);
});

test("state tables bold changed cells and reject ragged rows", () => {
  const out = tableBlock(
    "What changes",
    ["Step", "x5", "x6"],
    [
      ["Start", "7", "0"],
      ["After add", "7", "14"],
    ],
    "body",
  );
  assert.match(out, /\\caption\{What changes\. Bold cells changed/);
  assert.match(out, /\\textbf\{14\}/);
  assert.match(out, /toprule/);
  assert.throws(() => tableBlock("T", ["A", "B"], [["only"]], "body"), /expected 2/);
});

test("running titles end on a whole word without filler", () => {
  assert.equal(
    shortTitle("CPU Instructions from First Principles and the Complete Machine"),
    "CPU Instructions",
  );
  assert.equal(shortTitle("Short title"), "Short title");
  assert.equal(
    shortTitle("A very long title about registers and memory systems"),
    "A very long title about",
  );
  assert.ok(shortTitle("x".repeat(80)).length <= 30);
});

test("profiles adjust geometry by pattern and fail loudly when they cannot", () => {
  const style = readFileSync(notesStyle, "utf8");
  const sheet = profileStyle(style, "one-page");
  assert.match(sheet, /paperwidth=297mm,paperheight=210mm/);
  assert.match(sheet, /fontsize=10pt/);
  assert.match(sheet, /f@size pt=10pt/);
  assert.match(profileStyle(style, "mobile"), /paperwidth=148mm/);
  assert.match(profileStyle(style, "print"), /linkcolor=black/);
  assert.throws(() => profileStyle("no geometry here", "compact"), /cannot adjust page geometry/);
});

test("guide quality gate catches reused diagrams, repeated sentences and thin bodies", () => {
  const long =
    "Registers hold the values being used right now inside the processor itself. " +
    "Memory is larger and slower, so loads and stores bridge the two worlds carefully.";
  const reused = guideQuality([
    { key: "a", bodyText: long, figureSpecs: ["same-spec"] },
    { key: "b", bodyText: long, figureSpecs: ["same-spec"] },
  ]);
  assert.ok(reused.errors.some((e) => /identical diagram/.test(e)));
  assert.ok(reused.errors.some((e) => /Sentence repeated/.test(e)));
  const thin = guideQuality([{ key: "a", bodyText: "One short line.", figureSpecs: [] }]);
  assert.ok(thin.warnings.some((w) => /thin/.test(w.message)));
  const clean = guideQuality([
    { key: "a", bodyText: long.repeat(3), figureSpecs: ["spec-a"] },
    {
      key: "b",
      bodyText:
        "Branches redirect the program counter when a comparison between two registers holds true. ".repeat(
          4,
        ),
      figureSpecs: ["spec-b"],
    },
  ]);
  assert.deepEqual(clean.errors, []);
});
