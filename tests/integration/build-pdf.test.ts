import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildPdf } from "../../scripts/pdf/build-pdf.js";
import { spawnSync } from "node:child_process";
const missing = spawnSync("pdflatex", ["--version"]).status !== 0;
test(
  "nested one-page build, fresh state, warnings and broken references",
  { skip: missing },
  (t) => {
    const root = mkdtempSync(join(tmpdir(), "notes with spaces "));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const file = join(root, "main.tex");
    const write = (text: string, extra = "") =>
      writeFileSync(
        file,
        "\\documentclass{article}\n" + extra + "\n\\begin{document}" + text + "\\end{document}",
      );
    write("Hello \\section{A}\\label{a} See \\ref{a}.");
    assert.equal(buildPdf(file).pages, 1);
    write("See \\ref{a}.");
    assert.throws(() => buildPdf(file), /undefined/);
    write("Hello \\cite{absent}");
    assert.throws(() => buildPdf(file), /undefined/);
    write("Hello \\char255");
    assert.throws(() => buildPdf(file), /Missing character/);
    write(
      "See \\cite{test}. \\index{entry}\\bibliographystyle{plain}\\bibliography{references}\\printindex",
      "\\usepackage{makeidx}\\makeindex",
    );
    writeFileSync(
      join(root, "references.bib"),
      "@book{test,author={Some Author},title={Test},publisher={Press},year={2001}}",
    );
    // makeindex is a separate TeX tool; where it is absent the build must
    // fail with a clear PATH message instead of a bare spawn error.
    if (spawnSync("which", ["makeindex"]).status === 0) {
      assert.ok(buildPdf(file).ok);
      assert.match(readFileSync(join(root, "main.ind"), "utf8"), /entry/);
      assert.match(readFileSync(join(root, "main.bbl"), "utf8"), /Test/);
    } else {
      assert.throws(() => buildPdf(file), /makeindex failed:.*PATH/);
    }
    const engine = spawnSync("sh", ["-c", "command -v pdflatex"], {
      encoding: "utf8",
    }).stdout.trim();
    const path = process.env.PATH;
    try {
      process.env.PATH = root;
      assert.throws(() => buildPdf(file, engine), /bibtex failed/);
    } finally {
      process.env.PATH = path;
    }
  },
);
test("caps unstable builds and rejects unsupported engine", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "notaya-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const engine = join(dir, "fake");
  writeFileSync(
    engine,
    '#!/bin/sh\nfor arg do case "$arg" in -output-directory=*) echo "Rerun to get" > "${arg#*=}/notes-template.log" ;; esac; done\n',
  );
  chmodSync(engine, 0o700);
  assert.throws(() => buildPdf("assets/latex/notes-template.tex", engine), /5 passes/);
  assert.throws(() => buildPdf("assets/latex/notes-template.tex", "tectonic"), /unsupported/);
});

test("times out a stalled engine and can retry", { skip: process.platform === "win32" }, (t) => {
  const dir = mkdtempSync(join(tmpdir(), "slow-tool-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const engine = join(dir, "slow");
  writeFileSync(engine, "#!/bin/sh\nexec sleep 10\n", { mode: 0o700 });
  const previous = process.env.NOTAYA_TIMEOUT_MS;
  try {
    process.env.NOTAYA_TIMEOUT_MS = "100";
    assert.throws(() => buildPdf("assets/latex/notes-template.tex", engine), /ETIMEDOUT/);
  } finally {
    if (previous === undefined) delete process.env.NOTAYA_TIMEOUT_MS;
    else process.env.NOTAYA_TIMEOUT_MS = previous;
  }
  if (spawnSync("which", ["pdflatex"]).status === 0)
    assert.ok(buildPdf("assets/latex/notes-template.tex", "pdflatex", dir).ok);
});
