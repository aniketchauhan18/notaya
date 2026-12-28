import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, cpSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { stage } from "../../scripts/authoring/author.js";
import { sheet } from "../../scripts/pdf/sheet.js";
import { buildExample, verifyGuide } from "../../scripts/verification/guide.js";
import { extras } from "../../scripts/authoring/extras.js";
import { loadStudy } from "../../scripts/research/study.js";
const skip = ["pdflatex", "pdftotext", "pdfinfo", "pdffonts", "pdftoppm"].some(
  (x) => spawnSync("which", [x]).status !== 0,
);
test(
  "all guide profiles, linked results, review receipts and optional pack",
  { skip },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "profiles-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    assert.equal(sheet("examples/learning/tiles/notes.txt", join(dir, "sheet")).pages, 1);
    const raw = parseYaml(readFileSync("examples/learning/tiles/guide.yaml", "utf8"));
    for (const profile of ["mobile", "compact", "print", "textbook", "book"]) {
      const out = join(dir, profile);
      const input = join(dir, "input-" + profile);
      const src = join(dir, "guide-" + profile);
      cpSync("examples/learning/tiles", input, { recursive: true });
      writeFileSync(join(input, "guide.yaml"), stringifyYaml({ ...raw, profile }));
      stage(input, src);
      const path = join(src, "study.json");
      buildExample(src, out);
      const report = await verifyGuide(join(out, "study.json"), join(out, "main.pdf"));
      assert.equal(report.status, "passed", JSON.stringify(report.errors));
      assert.equal(report.delivery.approval, "pending");
      assert.ok(report.mathematics?.checked.includes("occupied"));
      assert.ok(
        !report.warnings.some((w) => w.code === "SHORT_OPENING" || w.code === "STRANDED_WORKED"),
        JSON.stringify(report.warnings),
      );
      const pages = readFileSync(join(out, "extracted.txt"), "utf8").split("\f");
      const contents = pages.findIndex((page) => page.includes("Contents"));
      const lesson = pages.findIndex((page) => page.includes("Worked example"));
      assert.equal(contents, profile === "compact" ? 0 : 1);
      assert.equal(lesson, contents + 1);
      const practice = pages.findIndex((page) => page.includes("Practice"));
      assert.ok(practice >= lesson);
      assert.match(pages[practice], /Q2\./);
      assert.equal(pages[lesson].match(/Q1\./g)?.length, 1);
      assert.ok(pages.findIndex((page) => page.includes("There are ten tiles")) > practice);
      if (profile !== "book") continue;
      const pack = extras(out, loadStudy(path).study!);
      const printed = (name: string) =>
        execFileSync("pdftotext", [join(pack, name + ".pdf"), "-"], { encoding: "utf8" });
      assert.doesNotMatch(printed("exercises"), /17 occupied/);
      assert.match(printed("solutions"), /17 occupied/);
      const content = join(dir, "content.json"),
        visual = join(dir, "visual.json");
      const review = (...args: string[]) =>
        spawnSync(process.execPath, [
          "--import",
          "tsx",
          "scripts/verification/review.ts",
          args[0],
          out,
          ...args.slice(1),
        ]).status;
      assert.equal(review("content", content), 0);
      assert.equal(review("prepare", visual), 0);
      assert.equal(review("approve", content, visual), 1);
      const v = JSON.parse(readFileSync(visual, "utf8"));
      Object.assign(v, {
        reviewer: "fixture",
        decision: "approved",
        pagesReviewed: report.layout!.pages.map((p) => p.page),
      });
      writeFileSync(visual, JSON.stringify(v));
      const c = JSON.parse(readFileSync(content, "utf8"));
      Object.assign(c, { reviewer: "test", author: "test", decision: "approved" });
      for (const k of Object.keys(c.areas)) c.areas[k] = "fixture only";
      writeFileSync(content, JSON.stringify(c));
      assert.equal(review("approve", content, visual), 1);
      c.reviewer = "second fixture";
      writeFileSync(content, JSON.stringify(c));
      assert.equal(review("approve", content, visual), 0);
      writeFileSync(join(out, "main.tex"), "changed");
      assert.equal(review("approve", content, visual), 1);
    }
  },
);
