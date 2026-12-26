// CLI: one machine-readable verification report for a diagram spec and,
// optionally, a compiled PDF. Agents attach this before claiming success.
// Exit 0 = every check passed, 1 = at least one failure.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { audit, pixelAudit, renderSvg, textOverflows, validateSpec } from "./diagrams.js";

const [specPath, pdfPath] = process.argv.slice(2);
if (!specPath) {
  console.error("usage: tsx scripts/diagrams/verify.ts <spec.json> [file.pdf]");
  process.exit(2);
}
const checks: { name: string; ok: boolean; detail: string }[] = [];
const add = (name: string, ok: boolean, detail = "") => checks.push({ name, ok, detail });

let spec;
try {
  spec = validateSpec(JSON.parse(readFileSync(specPath, "utf8")));
  add("spec-valid", true);
} catch (e) {
  add("spec-valid", false, String(e));
  console.log(JSON.stringify({ ok: false, checks }, null, 2));
  process.exit(1);
}
for (const [name, errors] of [
  ["line-audit", audit(spec)],
  ["pixel-audit", pixelAudit(spec)],
  ["text-overflow", textOverflows(spec)],
] as const) {
  add(name, errors.length === 0, errors.join("; "));
}
add("alt-text", Boolean(spec.alt), spec.alt ? "" : "spec.alt missing");
add("renders-svg", renderSvg(spec).includes("<svg"));

if (pdfPath) {
  add("pdf-exists", existsSync(pdfPath));
  if (existsSync(pdfPath)) {
    try {
      const info = execFileSync("pdfinfo", [pdfPath], { encoding: "utf8" });
      const pages = /Pages:\s+(\d+)/.exec(info)?.[1];
      add("pdf-pages", Number(pages) > 0, `${pages} pages`);
      const text = execFileSync("pdftotext", [pdfPath, "-"], { encoding: "utf8" });
      add("pdf-no-em-dash", !text.includes("\u2014"));
    } catch (e) {
      add("pdf-readable", false, String(e));
    }
  }
}
const ok = checks.every((c) => c.ok);
console.log(JSON.stringify({ ok, checks }, null, 2));
process.exit(ok ? 0 : 1);
