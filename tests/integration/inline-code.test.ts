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
      readFileSync(join(tildeSrc, "guide.yaml"), "utf8").replace(
        "There are twelve tiles.",
        '"`~12`"',
      ),
    );
    stage(tildeSrc, tildeStaged);
    buildExample(tildeStaged, tildeOk);
    const tildePass = await verifyGuide(join(tildeOk, "study.json"), join(tildeOk, "main.pdf"));
    assert.equal(tildePass.status, "passed", JSON.stringify(tildePass.errors));

    cpSync(tildeStaged, tildeBadIn, { recursive: true });
    writeFileSync(
      join(tildeBadIn, "main.tex"),
      readFileSync(join(tildeBadIn, "main.tex"), "utf8").replace("\\textasciitilde{}12}", "12}"),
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
      readFileSync(join(dollarSrc, "guide.yaml"), "utf8").replace(
        "There are twelve tiles.",
        '"`$HOME`"',
      ),
    );
    stage(dollarSrc, dollarStaged);
    buildExample(dollarStaged, dollarOk);
    const dollarPass = await verifyGuide(join(dollarOk, "study.json"), join(dollarOk, "main.pdf"));
    assert.equal(dollarPass.status, "passed", JSON.stringify(dollarPass.errors));

    cpSync(dollarStaged, dollarBadIn, { recursive: true });
    writeFileSync(
      join(dollarBadIn, "main.tex"),
      readFileSync(join(dollarBadIn, "main.tex"), "utf8").replace("\\$HOME}", "HOME}"),
    );
    buildExample(dollarBadIn, dollarBad);
    const dollarFail = await verifyGuide(
      join(dollarBad, "study.json"),
      join(dollarBad, "main.pdf"),
    );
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
    writeFileSync(join(oneIn, "main.tex"), tex.replace(/print\("a[^"]*b"\)/, 'print("a b")'));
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
      tex.replace(/print\("a[^"]*b"\)/, 'print("a \\hspace*{2\\fontdimen2\\font}b")'),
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
          if (profile === "mobile")
            assert.ok(widthPt < 450, `Expected A5 width for mobile, got ${widthPt}`);
          else assert.ok(widthPt > 550, `Expected A4 width for ${profile}, got ${widthPt}`);
          const sty = readFileSync(join(out, "notaya.sty"), "utf8");
          if (profile === "compact") assert.match(sty, /left=34mm,right=34mm/);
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
