// CLI: compile a .tex file twice (contents/references need two passes)
// and report page count plus overfull/undefined/missing-glyph warnings as JSON.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
const tex = process.argv[2];
if (!tex || !existsSync(tex)) {
  console.error("usage: tsx scripts/build-pdf.ts <file.tex> [pdflatex-path]");
  process.exit(2);
}
const engine = process.argv[3] ?? "pdflatex";
const base = tex.replace(/\.tex$/, "");
for (let pass = 1; pass <= 2; pass++)
  execFileSync(engine, ["-interaction=nonstopmode", "-halt-on-error", tex], { stdio: "inherit" });
// Bibliography and index passes run only when their inputs exist, so
// simple documents keep the fast two-pass path.
if (existsSync(`${base}.bib`)) {
  try {
    execFileSync("bibtex", [base], { stdio: "inherit" });
  } catch {
    /* warnings surface in log */
  }
  execFileSync(engine, ["-interaction=nonstopmode", "-halt-on-error", tex], { stdio: "inherit" });
}
if (existsSync(`${base}.idx`)) {
  try {
    execFileSync("makeindex", [base], { stdio: "inherit" });
  } catch {
    /* warnings surface in log */
  }
  execFileSync(engine, ["-interaction=nonstopmode", "-halt-on-error", tex], { stdio: "inherit" });
}
const log = readFileSync(tex.replace(/\.tex$/, ".log"), "utf8");
const pages = /Output written on .* \((\d+) pages/.exec(log)?.[1];
const warnings = log.split("\n").filter((l) => /Overfull|undefined|Missing character/.test(l));
console.log(JSON.stringify({ ok: true, pages: Number(pages), warnings }, null, 2));
