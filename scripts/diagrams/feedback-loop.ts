// CLI: render + audit each spec 50 times. Deterministic output must pass
// every iteration; any failure means the spec, not luck, needs fixing.
import { readFileSync } from "node:fs";
import { audit, pixelAudit, renderSvg, validateSpec } from "./diagrams.js";
const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("usage: tsx scripts/diagrams/feedback-loop.ts <spec.json>...");
  process.exit(2);
}
let pass = 0,
  fail = 0;
for (let i = 0; i < 50; i++)
  for (const f of files) {
    const spec = validateSpec(JSON.parse(readFileSync(f, "utf8")));
    const errors = [...audit(spec), ...pixelAudit(spec)];
    const svg = renderSvg(spec);
    if (errors.length === 0 && svg.includes("<svg")) pass++;
    else {
      fail++;
      console.log(f, errors);
    }
  }
console.log(JSON.stringify({ iterations: 50, specs: files.length, pass, fail }));
process.exit(fail ? 1 : 0);
