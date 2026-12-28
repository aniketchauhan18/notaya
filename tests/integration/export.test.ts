import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  cpSync,
  rmSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
  symlinkSync,
  renameSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync, execFileSync } from "node:child_process";
import { parse, stringify } from "yaml";
import { checkPack, exportGuide } from "../../scripts/verification/export.js";
import { buildPdf } from "../../scripts/pdf/build-pdf.js";
import { sheet } from "../../scripts/pdf/sheet.js";
import { init } from "../../scripts/authoring/author.js";
import { semantic } from "../../scripts/diagrams/semantic.js";
import { verifyGuide } from "../../scripts/verification/guide.js";

const skip = ["pdflatex", "pdftotext", "pdfinfo", "pdffonts", "pdftoppm"].some(
  (cmd) => spawnSync("which", [cmd]).status !== 0,
);
const cli = (cwd: string, ...args: string[]) => {
  const run = spawnSync(
    process.execPath,
    ["--import", import.meta.resolve("tsx"), resolve("scripts/notaya.ts"), ...args, "--json"],
    { cwd, encoding: "utf8" },
  );
  const data = JSON.parse(run.stdout);
  assert.equal(run.status, data.exitCode, run.stderr);
  return data;
};
test("CLI emits one JSON result for help, usage errors and version", (t) => {
  const root = mkdtempSync(join(tmpdir(), "cli-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.match(cli(root, "generate", "--help").message, /--extras/);
  assert.equal(
    cli(root, "--version").version,
    JSON.parse(readFileSync("package.json", "utf8")).version,
  );
  assert.equal(cli(root, "generate", "bad", "--extra").exitCode, 2);
  assert.equal(cli(root, "export", "missing").exitCode, 2);
});
test(
  "new directories allow spaces and missing parents, never existing targets",
  { skip: skip || !existsSync("assets/fonts/Caveat.ttf") },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), "paths-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const yaml = join(root, "loan.yml");
    cpSync("examples/diagrams/loan.yaml", yaml);
    for (const kind of ["sheet", "diagrams", "init"]) {
      const out = join(root, kind, "new folder");
      const create = async () =>
        kind === "sheet"
          ? sheet("examples/learning/tiles/notes.txt", out)
          : kind === "init"
            ? init(out)
            : semantic(yaml, out);
      if (kind === "diagrams") assert.equal(cli(root, "diagrams", yaml, out).count, 1);
      else await create();
      writeFileSync(join(out, "sentinel"), "keep");
      await assert.rejects(create, /EEXIST/);
      assert.equal(readFileSync(join(out, "sentinel"), "utf8"), "keep");
    }
  },
);
test("verified export excludes private material and detects stale extras", { skip }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "deliver-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const src = join(dir, "draft"),
    root = join(dir, "build");
  cpSync("examples/learning/tiles", src, { recursive: true });
  writeFileSync(join(src, ".private-note"), "private");
  writeFileSync(join(src, "unrelated.txt"), "notes");
  const yaml = join(src, "guide.yaml");
  const input = parse(readFileSync(yaml, "utf8"));
  const task = input.chapters.tiles.independent;
  task.prompt += " Use `total`.";
  task.rationale = "**Check** $3 + 3 + 3 + 3 + 3 + 3 = 18$. Subtract the empty one.";
  task.mistake = "Do not mix up \\$5 & 5 spaces.";
  writeFileSync(yaml, stringify(input));
  const data = cli(dir, "generate", "draft", "build", "--extras");
  assert.equal(data.exitCode, 0, JSON.stringify(data));
  assert.equal(data.extras.status, "passed");
  const txt = execFileSync("pdftotext", [join(root, "extras/solutions.pdf"), "-"], {
    encoding: "utf8",
  });
  assert.doesNotMatch(txt, /\$3|18\$|\*\*/);
  assert.match(txt, /\$5 & 5/);
  assert.match(txt, /17 occupied/);
  const deliver = (name: string, extras = false, sources = false) =>
    exportGuide(root, join(dir, name), { extras, sources });
  assert.deepEqual(deliver("pdf").files, ["main.pdf"]);
  assert.throws(() => deliver("pdf"), /new export/);
  const all = deliver("all", true, true);
  assert.equal(all.approval, "pending");
  assert.deepEqual(readdirSync(join(dir, "all")).sort(), [
    "extras",
    "main.pdf",
    "main.tex",
    "notaya.sty",
    "values.tex",
  ]);
  assert.ok(buildPdf(join(dir, "all/main.tex")).ok);
  const prev = join(root, data.verification.layout.index);
  const verify = () => verifyGuide(join(root, "study.json"), join(root, "main.pdf"));
  const next = await verify();
  assert.equal(next.status, "passed");
  assert.ok(!existsSync(prev));
  const keep = join(root, next.layout!.index, "..", "personal.txt");
  writeFileSync(keep, "keep");
  await verify();
  assert.ok(existsSync(keep));
  const path = join(root, "extras/tasks.json");
  const saved = readFileSync(path);
  writeFileSync(path, "[]");
  assert.throws(() => deliver("bad", true), /tasks.json/);
  assert.ok(!existsSync(join(dir, "bad")));
  assert.equal(deliver("still-valid").files.length, 1);
  writeFileSync(path, saved);
  assert.equal(checkPack(root).status, "passed");
  renameSync(path, path + ".bak");
  assert.throws(() => deliver("missing", true), /tasks.json/);
  symlinkSync(path + ".bak", path);
  assert.throws(() => deliver("linked", true), /link/);
  writeFileSync(join(root, "main.pdf"), "edited");
  assert.throws(() => deliver("changed"), /Verify/);
});

test(
  "Corrupt cache entries are replaced, interrupted files are ignored",
  { skip: !existsSync("assets/fonts/Caveat.ttf") },
  async (t) => {
    const { renderFigures } = await import("../../scripts/verification/figures.js");
    const dir = mkdtempSync(join(tmpdir(), "cache-retry-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const root = join(dir, "example"),
      cache = join(dir, "cache");
    cpSync("examples/learning/cache", root, { recursive: true });
    const study = JSON.parse(readFileSync(join(root, "study.json"), "utf8"));
    renderFigures(root, study, cache);
    const receipts = readdirSync(cache).map((key) => join(cache, key, "hashes.json"));
    assert.equal(receipts.length, 2);
    writeFileSync(receipts[0], "{");
    rmSync(join(receipts[1], "..", "image.png"));
    renderFigures(root, study, cache);
    for (const receipt of receipts) assert.ok(JSON.parse(readFileSync(receipt, "utf8"))[".png"]);
  },
);

test(
  "newly printed solutions in the wrong order fail before receipt comparison",
  { skip },
  async (t) => {
    const { extras } = await import("../../scripts/authoring/extras.js");
    const { loadStudy } = await import("../../scripts/research/study.js");
    const root = mkdtempSync(join(tmpdir(), "pairing-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    cpSync("examples/learning/history", root, { recursive: true });
    writeFileSync(join(root, "build.json"), "{}");
    const pack = extras(root, loadStudy(join(root, "study.json")).study!);
    const file = join(pack, "solutions.tex");
    const original = readFileSync(file, "utf8");
    const answers = [
      ...original.matchAll(/\\notayamark\{answer-start\}\{[^}]+\}(.+?)\\notayamark\{answer-end\}/g),
    ].map((m) => m[1]);
    assert.equal(answers.length, 2);
    writeFileSync(
      file,
      original
        .replace(answers[0], "TEMP")
        .replace(answers[1], answers[0])
        .replace("TEMP", answers[1]),
    );
    buildPdf(file);
    assert.throws(() => checkPack(root), /Cannot verify solutions/);
  },
);
test("malformed raw diagrams fail with a machine-readable field path", (t) => {
  const root = mkdtempSync(join(tmpdir(), "raw-diagram-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bad = JSON.parse(readFileSync("examples/diagrams/architecture/cache.spec.json", "utf8"));
  delete bad.boxes[0].label;
  const path = join(root, "missing.spec.json");
  writeFileSync(path, JSON.stringify(bad));
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/diagrams/verify.ts", path],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 1);
  assert.equal(result.stderr, "");
  assert.match(JSON.parse(result.stdout).checks[0].detail, /boxes\.0\.label/);
});
