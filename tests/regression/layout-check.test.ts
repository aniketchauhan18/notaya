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
