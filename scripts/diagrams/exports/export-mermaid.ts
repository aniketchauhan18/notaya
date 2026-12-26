// Export an audited Notaya spec as Mermaid flowchart DSL, for docs and
// GitHub rendering. Inspired by Mermaid skills (text DSL, auto-layout);
// geometry is dropped on purpose, Mermaid lays out its own.
import { readFileSync, writeFileSync } from "node:fs";
import { validateSpec, type DiagramSpec } from "../diagrams.js";

const clean = (s: string) => s.replace(/"/g, "'").replace(/\n/g, " ");

export function toMermaid(spec: DiagramSpec): string {
  const lines = [`flowchart LR`, `  %% ${clean(spec.title)}`];
  for (const b of spec.boxes) {
    const label = clean(b.label);
    const shape =
      b.shape === "ellipse"
        ? `(("${label}"))`
        : b.shape === "diamond"
          ? `{"${label}"}`
          : `["${label}"]`;
    lines.push(`  ${b.id}${shape}`);
    lines.push(`  style ${b.id} fill:${b.fill},stroke:#1e1e1e`);
  }
  for (const c of spec.connectors) {
    lines.push(c.label ? `  ${c.from} -->|${clean(c.label)}| ${c.to}` : `  ${c.from} --> ${c.to}`);
  }
  return lines.join("\n") + "\n";
}

if (process.argv[1]?.split(/[\\/]/).pop()?.match(/^export-mermaid\.[tj]s$/)) {
  const [specPath, outPath] = process.argv.slice(2);
  if (!specPath || !outPath) {
    console.error("Usage: npx tsx scripts/diagrams/exports/export-mermaid.ts <spec.json> <out.mmd>");
    process.exit(2);
  }
  const spec = validateSpec(JSON.parse(readFileSync(specPath, "utf8")));
  writeFileSync(outPath, toMermaid(spec));
  console.log(JSON.stringify({ ok: true, out: outPath }));
}
