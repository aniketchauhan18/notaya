import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, cpSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { stage } from "../../scripts/authoring/author.js";
import { sheet } from "../../scripts/pdf/sheet.js";
import { buildExample, exerciseTextMatches, verifyGuide } from "../../scripts/verification/guide.js";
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
test(
  "swapping Q1 and Q2 answer text in staged TeX fails verification",
  { skip },
  async (t) => {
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
  },
);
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
test(
  "changing worked solution 12 to 112 in TeX fails verification",
  { skip },
  async (t) => {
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
  },
);
test("complete span comparison rejects numeric, sign, unit and case mismatches", () => {
  const calcs = [{ id: "occupied", section: "tiles", expression: "3*6-1", expected: "17", answer: "tiles-independent-answer" }];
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
  assert.equal(exerciseTextMatches("@value(occupied)", "`@value(occupied)`", "solution", calcs), true);
  assert.equal(exerciseTextMatches("17", "`@value(occupied)`", "solution", calcs), false);
  assert.equal(exerciseTextMatches("17", "@value(occupied)", "solution", calcs), true);
  assert.equal(exerciseTextMatches("C:\\temp\\file", "`C:\\temp\\file`", "solution"), true);
  assert.equal(exerciseTextMatches("Run a*b then c~d.", "Run `a*b` then `c~d`.", "solution"), true);
  assert.equal(exerciseTextMatches("−12", "-12", "solution"), true);
  assert.equal(exerciseTextMatches("There are\n17   occupied spaces.", "There are 17 occupied spaces.", "solution"), true);
  assert.equal(exerciseTextMatches("How many tiles?", "How many tiles", "prompt"), true);
  assert.equal(exerciseTextMatches("12", "12", "solution"), true);
});
test(
  "inline code multiplication operator mismatch 2*3*4 vs 234 fails in compiled guide",
  { skip },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "wrong-op-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const src = join(dir, "src"),
      staged = join(dir, "staged"),
      okOut = join(dir, "ok-out"),
      edited = join(dir, "edited"),
      out = join(dir, "out");
    cpSync("examples/learning/tiles", src, { recursive: true });
    const yamlPath = join(src, "guide.yaml");
    writeFileSync(
      yamlPath,
      readFileSync(yamlPath, "utf8").replace("There are twelve tiles.", '"`2*3*4`"'),
    );
    stage(src, staged);
    buildExample(staged, okOut);
    const okRes = await verifyGuide(join(okOut, "study.json"), join(okOut, "main.pdf"));
    assert.equal(okRes.status, "passed", JSON.stringify(okRes.errors));

    cpSync(staged, edited, { recursive: true });
    const texPath = join(edited, "main.tex");
    const origTex = readFileSync(texPath, "utf8");
    const matches = origTex.match(/2\*3\*4\}/g) ?? [];
    assert.equal(matches.length, 1, "Expected exactly one target 2*3*4 in staged TeX");
    const mutatedTex = origTex.replace("2*3*4}", "234}");
    assert.notEqual(mutatedTex, origTex);
    writeFileSync(texPath, mutatedTex);
    buildExample(edited, out);
    const extracted = execFileSync("pdftotext", [join(out, "main.pdf"), "-"], { encoding: "utf8" });
    assert.match(extracted, /\b234\b/);
    const result = await verifyGuide(join(out, "study.json"), join(out, "main.pdf"));
    assert.equal(result.status, "failed");
    assert.equal(result.delivery.stage, "blocked");
    assert.ok(
      result.errors.some((e) => e.code === "EXERCISE_TEXT" && e.path === "tiles-worked"),
      JSON.stringify(result.errors),
    );
  },
);
test(
  "literal tilde and dollar in inline code pass as-is and fail when stripped in PDF",
  { skip },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "literal-code-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));

    // 1. `~12` positive control and `12` negative mutation
    const tildeSrc = join(dir, "tilde-src"),
      tildeStaged = join(dir, "tilde-staged"),
      tildeOk = join(dir, "tilde-ok"),
      tildeBad = join(dir, "tilde-bad"),
      tildeBadIn = join(dir, "tilde-bad-in");
    cpSync("examples/learning/tiles", tildeSrc, { recursive: true });
    writeFileSync(
      join(tildeSrc, "guide.yaml"),
      readFileSync(join(tildeSrc, "guide.yaml"), "utf8").replace("There are twelve tiles.", '"`~12`"'),
    );
    stage(tildeSrc, tildeStaged);
    buildExample(tildeStaged, tildeOk);
    const tildePass = await verifyGuide(join(tildeOk, "study.json"), join(tildeOk, "main.pdf"));
    assert.equal(tildePass.status, "passed", JSON.stringify(tildePass.errors));

    cpSync(tildeStaged, tildeBadIn, { recursive: true });
    writeFileSync(
      join(tildeBadIn, "main.tex"),
      readFileSync(join(tildeBadIn, "main.tex"), "utf8").replace(
        "\\textasciitilde{}12}",
        "12}",
      ),
    );
    buildExample(tildeBadIn, tildeBad);
    const tildeFail = await verifyGuide(join(tildeBad, "study.json"), join(tildeBad, "main.pdf"));
    assert.equal(tildeFail.status, "failed");
    assert.ok(
      tildeFail.errors.some((e) => e.code === "EXERCISE_TEXT" && e.path === "tiles-worked"),
      JSON.stringify(tildeFail.errors),
    );

    // 2. `$HOME` positive control and `HOME` negative mutation
    const dollarSrc = join(dir, "dollar-src"),
      dollarStaged = join(dir, "dollar-staged"),
      dollarOk = join(dir, "dollar-ok"),
      dollarBad = join(dir, "dollar-bad"),
      dollarBadIn = join(dir, "dollar-bad-in");
    cpSync("examples/learning/tiles", dollarSrc, { recursive: true });
    writeFileSync(
      join(dollarSrc, "guide.yaml"),
      readFileSync(join(dollarSrc, "guide.yaml"), "utf8").replace("There are twelve tiles.", '"`$HOME`"'),
    );
    stage(dollarSrc, dollarStaged);
    buildExample(dollarStaged, dollarOk);
    const dollarPass = await verifyGuide(join(dollarOk, "study.json"), join(dollarOk, "main.pdf"));
    assert.equal(dollarPass.status, "passed", JSON.stringify(dollarPass.errors));

    cpSync(dollarStaged, dollarBadIn, { recursive: true });
    writeFileSync(
      join(dollarBadIn, "main.tex"),
      readFileSync(join(dollarBadIn, "main.tex"), "utf8").replace(
        "\\$HOME}",
        "HOME}",
      ),
    );
    buildExample(dollarBadIn, dollarBad);
    const dollarFail = await verifyGuide(join(dollarBad, "study.json"), join(dollarBad, "main.pdf"));
    assert.equal(dollarFail.status, "failed");
    assert.ok(
      dollarFail.errors.some((e) => e.code === "EXERCISE_TEXT" && e.path === "tiles-worked"),
      JSON.stringify(dollarFail.errors),
    );
  },
);
test(
  "significant spaces in inline code pass when matching and fail when spaces are removed or added",
  { skip },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "code-spaces-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const src = join(dir, "src"),
      staged = join(dir, "staged"),
      okOut = join(dir, "ok"),
      oneIn = join(dir, "one-in"),
      oneOut = join(dir, "one-out"),
      threeIn = join(dir, "three-in"),
      threeOut = join(dir, "three-out");
    cpSync("examples/learning/tiles", src, { recursive: true });
    writeFileSync(
      join(src, "guide.yaml"),
      readFileSync(join(src, "guide.yaml"), "utf8").replace(
        "There are twelve tiles.",
        "'`print(\"a  b\")`'",
      ),
    );
    stage(src, staged);
    buildExample(staged, okOut);
    const okRes = await verifyGuide(join(okOut, "study.json"), join(okOut, "main.pdf"));
    assert.equal(
      okRes.status,
      "passed",
      JSON.stringify({ errors: okRes.errors, warnings: okRes.warnings }),
    );

    // Mutate staged TeX to 1 space
    cpSync(staged, oneIn, { recursive: true });
    const tex = readFileSync(join(oneIn, "main.tex"), "utf8");
    writeFileSync(
      join(oneIn, "main.tex"),
      tex.replace(/print\("a[^"]*b"\)/, 'print("a b")'),
    );
    buildExample(oneIn, oneOut);
    const oneRes = await verifyGuide(join(oneOut, "study.json"), join(oneOut, "main.pdf"));
    assert.equal(oneRes.status, "failed", "Expected 1-space mutation to fail");
    assert.ok(
      oneRes.errors.some((e) => e.code === "EXERCISE_TEXT" && e.path === "tiles-worked"),
      JSON.stringify(oneRes.errors),
    );

    // Mutate staged TeX to 3 spaces
    cpSync(staged, threeIn, { recursive: true });
    writeFileSync(
      join(threeIn, "main.tex"),
      tex.replace(
        /print\("a[^"]*b"\)/,
        'print("a \\hspace*{2\\fontdimen2\\font}b")',
      ),
    );
    buildExample(threeIn, threeOut);
    const threeRes = await verifyGuide(join(threeOut, "study.json"), join(threeOut, "main.pdf"));
    assert.equal(threeRes.status, "failed", "Expected 3-space mutation to fail");
    assert.ok(
      threeRes.errors.some((e) => e.code === "EXERCISE_TEXT" && e.path === "tiles-worked"),
      JSON.stringify(threeRes.errors),
    );
  },
);
test(
  "one, two, four, leading/trailing spaces, punctuation and prose+code across book, compact and mobile profiles",
  { skip },
  async (t) => {
    const cases = [
      { name: "two-spans-and-four-spaces", text: "Run `a b` and `c    d`." },
      { name: "leading-trailing-spaces", text: "Keep ` a  b ` intact." },
      { name: "punctuation-boundaries", text: "Call `foo`, `foo()`, and `bar.`." },
    ];
    for (const c of cases) {
      for (const profile of ["book", "compact", "mobile"] as const) {
        await t.test(`${c.name} [${profile}]`, async (st) => {
          const dir = mkdtempSync(join(tmpdir(), `sp-${c.name}-${profile}-`));
          st.after(() => rmSync(dir, { recursive: true, force: true }));
          const src = join(dir, "src"),
            staged = join(dir, "staged"),
            out = join(dir, "out");
          cpSync("examples/learning/tiles", src, { recursive: true });
          const parsed = parseYaml(readFileSync(join(src, "guide.yaml"), "utf8"));
          parsed.profile = profile;
          parsed.chapters.tiles.worked.solution = c.text;
          writeFileSync(join(src, "guide.yaml"), stringifyYaml(parsed));
          stage(src, staged);
          const stagedStudy = JSON.parse(readFileSync(join(staged, "study.json"), "utf8"));
          assert.equal(stagedStudy.profile, profile);
          buildExample(staged, out);
          const res = await verifyGuide(join(out, "study.json"), join(out, "main.pdf"));
          assert.equal(res.profile, profile);
          const info = execFileSync("pdfinfo", [join(out, "main.pdf")], { encoding: "utf8" });
          const widthPt = Number(/Page size:\s+([\d.]+)/.exec(info)?.[1]);
          if (profile === "mobile") assert.ok(widthPt < 450, `Expected A5 width for mobile, got ${widthPt}`);
          else assert.ok(widthPt > 550, `Expected A4 width for ${profile}, got ${widthPt}`);
          const sty = readFileSync(join(out, "notaya.sty"), "utf8");
          if (profile === "compact") assert.match(sty, /left=25mm,right=25mm/);
          assert.equal(
            res.status,
            "passed",
            `${c.name} [${profile}] failed: ${JSON.stringify({ errors: res.errors, warnings: res.warnings })}`,
          );
        });
      }
    }
  },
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
    guide.scope = (guide.scope + " ").repeat(30);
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
