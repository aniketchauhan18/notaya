// CLI: audit a diagram spec before rendering.
// Exit 0 = clean, 1 = violations (JSON on stdout). Agents: fix every error, rerun.
import { readFileSync } from "node:fs";
import { audit, pixelAudit, validateSpec } from "./diagrams.js";
if (!process.argv[2]) {
  console.error("usage: tsx scripts/diagrams/audit-lines.ts <spec.json>");
  process.exit(2);
}
const spec = validateSpec(JSON.parse(readFileSync(process.argv[2], "utf8")));
const errors = [...audit(spec), ...pixelAudit(spec)];
console.log(JSON.stringify({ ok: errors.length === 0, errors }, null, 2));
process.exit(errors.length ? 1 : 0);
