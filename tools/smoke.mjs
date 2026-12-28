import {
  mkdtempSync,
  mkdirSync,
  cpSync,
  rmSync,
  existsSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, delimiter } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const base = mkdtempSync(join(tmpdir(), "notaya-smoke-"));
const zipExtract = join(base, "zip extract"),
  root = join(zipExtract, "notaya"),
  cwd = join(base, "other workspace");
try {
  mkdirSync(zipExtract);
  mkdirSync(cwd);
  execFileSync("unzip", ["-q", resolve("dist/notaya.zip"), "-d", zipExtract], { stdio: "inherit" });
  assert.ok(existsSync(join(root, "SKILL.md")));
  assert.ok(existsSync(join(root, "assets/fonts/Caveat.ttf")));
  assert.match(readFileSync(join(root, "assets/fonts/OFL.txt"), "utf8"), /SIL OPEN FONT LICENSE/i);
  assert.ok(!existsSync(join(root, "node_modules")));
  assert.ok(!existsSync(join(root, "README.md")));
  assert.ok(!existsSync(join(root, "IMPLEMENTATION_PLAN.md")));
  assert.ok(!existsSync(join(root, "CLAUDE_SKILL_PLAN.md")));
  execFileSync(process.execPath, ["tools/check.mjs", root], { stdio: "inherit" });
  const env = {
    ...process.env,
    NOTAYA_CACHE_DIR: join(base, "cache"),
    PATH: process.env.PATH.split(delimiter)
      .filter((d) => !d.includes("node_modules"))
      .join(delimiter),
  };
  const node = (args, where = cwd, runEnv = env) =>
    execFileSync(process.execPath, args, { cwd: where, env: runEnv, stdio: "inherit" });
  node([process.execPath ? process.env.npm_execpath : "npm", "run", "setup"], root);
  assert.ok(!existsSync(join(root, "node_modules/tsx")));

  // Run all portable commands after setup without network downloads.
  const offlineEnv = { ...env, npm_config_offline: "true" };
  const cli = join(root, "scripts/notaya.mjs");
  const spec = join(root, "examples/diagrams/architecture/cache.spec.json");
  node([join(root, "scripts/environment/fetch-font.js")], cwd, offlineEnv);
  node([join(root, "scripts/diagrams/verify.js"), spec], cwd, offlineEnv);
  node([join(root, "scripts/diagrams/feedback-loop.js"), spec], cwd, offlineEnv);
  node(
    [join(root, "scripts/diagrams/diagrams.js"), spec, join(cwd, "standalone.png")],
    cwd,
    offlineEnv,
  );
  assert.ok(existsSync(join(cwd, "standalone.png")));
  node([cli, "init", "draft"], cwd, offlineEnv);
  assert.ok(existsSync(join(cwd, "draft/guide.yaml")));
  node(
    [cli, "diagrams", join(root, "examples/diagrams/loan.yaml"), "diagram", "--latex"],
    cwd,
    offlineEnv,
  );
  assert.ok(existsSync(join(cwd, "diagram/diagram.pdf")));
  assert.match(readFileSync(join(cwd, "diagram/diagram.tex"), "utf8"), /figure-1\.png/);
  assert.ok(existsSync(join(cwd, "diagram/figure-1.png")));
  const drawing = JSON.parse(readFileSync(join(cwd, "diagram/figure-1.excalidraw"), "utf8"));
  const arrow = drawing.elements.find((e) => e.id === "arrow-0");
  const label = drawing.elements.find((e) => e.id === "arrow-0-label");
  assert.equal(label.x + label.width / 2, arrow.x + arrow.width / 2);
  assert.ok(existsSync(join(cwd, "diagram/figure-1.mmd")));
  const sheetRes = JSON.parse(
    execFileSync(
      process.execPath,
      [cli, "sheet", join(root, "examples/learning/tiles/notes.txt"), join(cwd, "sheet-out")],
      { cwd, env: offlineEnv, encoding: "utf8" },
    ),
  );
  assert.equal(sheetRes.pages, 1);
  assert.ok(existsSync(join(cwd, "sheet-out/main.pdf")));
  cpSync(join(root, "examples/learning/cache"), join(cwd, "lesson"), { recursive: true });
  node([cli, "generate", "lesson", "output"], cwd, offlineEnv);
  assert.equal(
    JSON.parse(readFileSync(join(cwd, "output/verification.json"), "utf8")).status,
    "passed",
  );
  assert.ok(existsSync(join(cwd, "output/main.pdf")));
  assert.ok(!existsSync(join(root, "build")));

  const cliJson = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, [cli, ...args, "--json"], {
        cwd,
        env: offlineEnv,
        encoding: "utf8",
      }),
    );
  assert.match(cliJson("export", "--help").message, /--sources/);
  assert.equal(
    cliJson("--version").version,
    JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version,
  );
  cpSync(join(root, "examples/learning/tiles"), join(cwd, "rich guide"), { recursive: true });
  const yaml = join(cwd, "rich guide/guide.yaml");
  writeFileSync(
    yaml,
    readFileSync(yaml, "utf8").replace(
      "Three sixes give eighteen spaces",
      "Three sixes give $3 + 3 + 3 + 3 + 3 + 3 = 18$ spaces",
    ),
  );
  writeFileSync(join(cwd, "rich guide/.private-note"), "keep private");
  assert.equal(
    cliJson("generate", "rich guide", "new folder/book", "--extras").extras.status,
    "passed",
  );
  assert.deepEqual(cliJson("export", "new folder/book", "pdf only").files, ["main.pdf"]);
  const bundle = cliJson("export", "new folder/book", "bundle", "--extras", "--sources");
  assert.ok(bundle.files.includes("extras/solutions.pdf"));
  assert.ok(!existsSync(join(cwd, "bundle/.private-note")));
  node([join(root, "scripts/pdf/build-pdf.js"), "bundle/main.tex"], cwd, offlineEnv);

  // Verify diagram-only setup and execution with PDF programs absent from PATH.
  const diagramExtract = join(base, "diagram-only");
  mkdirSync(diagramExtract);
  execFileSync("unzip", ["-q", resolve("dist/notaya.zip"), "-d", diagramExtract], {
    stdio: "inherit",
  });
  const diagramRoot = join(diagramExtract, "notaya");
  const pdfTools = new Set([
    "pdflatex",
    "pdftotext",
    "pdfinfo",
    "pdffonts",
    "pdftoppm",
    "kpsewhich",
    "bibtex",
    "makeindex",
  ]);
  const cleanBin = join(base, "no-pdf-bin");
  mkdirSync(cleanBin);
  const dirs = env.PATH.split(delimiter).filter(Boolean);
  for (const d of dirs) {
    if (!existsSync(d)) continue;
    for (const name of readdirSync(d)) {
      if (pdfTools.has(name) || existsSync(join(cleanBin, name))) continue;
      try {
        symlinkSync(join(d, name), join(cleanBin, name));
      } catch {}
    }
  }
  const noPdfEnv = { ...env, PATH: cleanBin };
  execFileSync(process.execPath, [process.env.npm_execpath, "run", "setup", "--", "--diagrams"], {
    cwd: diagramRoot,
    env: noPdfEnv,
    stdio: "inherit",
  });
  execFileSync(
    process.execPath,
    [
      join(diagramRoot, "scripts/notaya.mjs"),
      "diagrams",
      join(diagramRoot, "examples/diagrams/loan.yaml"),
      join(cwd, "diagram-no-pdf"),
    ],
    { cwd, env: { ...noPdfEnv, npm_config_offline: "true" }, stdio: "inherit" },
  );
  assert.ok(existsSync(join(cwd, "diagram-no-pdf/figure-1.png")));
  assert.ok(existsSync(join(cwd, "diagram-no-pdf/figure-1.excalidraw")));
  assert.ok(existsSync(join(cwd, "diagram-no-pdf/figure-1.mmd")));
  console.log("Verified production-only installation from extracted ZIP in a separate workspace.");
} finally {
  rmSync(base, { recursive: true, force: true });
}
