import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { buildExample, verifyGuide } from "../../scripts/verification/guide.js";
const missing =
  ["pdflatex", "pdfinfo", "pdftotext", "pdftoppm", "pdffonts"].some(
    (cmd) => spawnSync("sh", ["-c", "command -v " + cmd]).status !== 0,
  ) || !existsSync("assets/fonts/Caveat.ttf");
test(
  "guide rejects missing second figure, altered export, missing label and unavailable inspector",
  { skip: missing },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "notaya-test-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const root = join(dir, "guide");
    buildExample("examples/learning/cache", root);
    const run = () => verifyGuide(join(root, "study.json"), join(root, "main.pdf"));
    const report = await run();
    assert.deepEqual(report.errors, []);
    assert.ok(report.typography?.fonts);
    const signoff = join(dir, "review.json");
    const review = (mode: string) =>
      spawnSync(process.execPath, [
        "--import",
        "tsx",
        "scripts/verification/review.ts",
        mode,
        root,
        signoff,
      ]).status;
    assert.equal(review("prepare"), 0);
    const signed = JSON.parse(readFileSync(signoff, "utf8"));
    signed.reviewer = "test";
    signed.decision = "approved";
    const save = () => writeFileSync(signoff, JSON.stringify(signed));
    save();
    assert.equal(review("check"), 1);
    signed.pagesReviewed = report.layout!.pages.map((p) => p.page);
    save();
    assert.equal(review("check"), 0);
    signed.pdfDigest = "stale";
    save();
    assert.equal(review("check"), 1);
    assert.equal(report.typography.embeddedFonts, report.typography.fonts);
    assert.ok(report.typography.sampledLines > 10);
    // Check physical page boundaries after tocloft and hyperref have run.
    const pages = readFileSync(join(root, "extracted.txt"), "utf8").split("\f");
    assert.match(pages[0], /Your train timetable/);
    assert.doesNotMatch(pages[0], /Contents/);
    assert.match(pages[1], /Contents/);
    assert.match(pages[1], /Solutions and self-check/);
    assert.doesNotMatch(pages[1], /A program may ask|Your train timetable/);
    assert.match(pages[2], /A program may ask/);
    const costPage = pages.find((p) => p.includes("Eight of ten requests hit"));
    assert.match(costPage ?? "", /Ten checks take/);
    assert.ok(!report.warnings.some((w) => ["SPARSE_PAGE", "STRANDED_WORKED"].includes(w.code)));
    // Compare the actual left edges of consecutive paragraphs in the finished PDF.
    const layout = spawnSync("pdftotext", ["-bbox-layout", join(root, "main.pdf"), "-"], {
      encoding: "utf8",
    }).stdout;
    const starts = Array.from(
      layout.matchAll(
        /<line xMin="([\d.]+)"[^>]*>\s*<word [^>]*>If<\/word>\s*<word [^>]*>each<\/word>/g,
      ),
      (m) => Number(m[1]),
    );
    assert.equal(starts.length, 2);
    assert.ok(Math.abs(starts[0] - starts[1]) < 0.5, "Paragraphs must share a left edge");
    const fonts = spawnSync("pdffonts", [join(root, "main.pdf")], { encoding: "utf8" }).stdout;
    assert.match(fonts, /LMRoman/);
    assert.doesNotMatch(fonts, /LMSans|LMMono/);
    const svg = readFileSync(join(root, "figures/paths.svg"), "utf8");
    assert.match(svg, /font-family="Caveat"/);
    assert.doesNotMatch(svg, /Latin Modern Roman/);
    assert.ok(existsSync(join(root, "notaya.sty")));
    const tex = join(root, "main.tex");
    const original = readFileSync(tex, "utf8");
    writeFileSync(tex, original + "% revision");
    assert.ok((await run()).errors.some((e) => e.code === "STALE"));
    writeFileSync(tex, original);
    const base = join(root, "figures/time");
    renameSync(base + ".png", base + ".hidden");
    assert.ok((await run()).errors.some((e) => e.code === "FIGURE" && e.path === "fig-1"));
    renameSync(base + ".hidden", base + ".png");
    const edit = base + ".excalidraw";
    const data = readFileSync(edit, "utf8");
    const graph = JSON.parse(data);
    const arrow = graph.elements.find((x: { type: string }) => x.type === "arrow");
    [arrow.startBinding, arrow.endBinding] = [arrow.endBinding, arrow.startBinding];
    writeFileSync(edit, JSON.stringify(graph));
    assert.ok((await run()).errors.some((e) => e.message.includes("Excalidraw")));
    writeFileSync(edit, data);
    const aux = join(root, "main.aux");
    const originalAux = readFileSync(aux, "utf8");
    writeFileSync(aux, readFileSync(aux, "utf8").replaceAll("paths-independent-answer", "missing"));
    assert.ok((await run()).errors.some((e) => e.code === "LABEL"));
    writeFileSync(aux, originalAux);
    const path = process.env.PATH;
    try {
      process.env.PATH = dir;
      assert.equal((await run()).status, "incomplete");
    } finally {
      process.env.PATH = path;
    }
  },
);
