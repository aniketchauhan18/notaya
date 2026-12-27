// CLI: audit each spec and repeat render to confirm deterministic output.
// Use --stress for 50 iterations; default runs one full audit and a repeat render.
import { readFileSync } from "node:fs";
import { audit, pixelAudit, renderSvg, textOverflows, validateSpec } from "./diagrams.js";
const args = process.argv.slice(2);
const stress = args.includes("--stress");
const files = args.filter((a) => a !== "--stress");
if (files.length === 0) {
  console.error("usage: tsx scripts/diagrams/feedback-loop.ts [--stress] <spec.json>...");
  process.exit(2);
}
const iterations = stress ? 50 : 2;
let pass = 0,
  fail = 0;
const firstSvg = new Map<string, string>();
for (let i = 0; i < iterations; i++)
  for (const f of files) {
    const spec = validateSpec(JSON.parse(readFileSync(f, "utf8")));
    const errors = i === 0 ? [...audit(spec), ...pixelAudit(spec), ...textOverflows(spec)] : [];
    const svg = renderSvg(spec);
    const baseline = firstSvg.get(f);
    if (!baseline) firstSvg.set(f, svg);
    if (errors.length === 0 && svg.includes("<svg") && (!baseline || svg === baseline)) pass++;
    else {
      fail++;
      console.log(f, errors.length ? errors : ["non-deterministic svg"]);
    }
  }
console.log(JSON.stringify({ iterations, specs: files.length, pass, fail }));
process.exit(fail ? 1 : 0);
