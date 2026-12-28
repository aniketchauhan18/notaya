// Export an audited Notaya spec as Mermaid flowchart DSL, for docs and
// GitHub rendering. Inspired by Mermaid skills (text DSL, auto-layout);
// geometry is dropped on purpose, Mermaid lays out its own.
import { readFileSync, writeFileSync } from "node:fs";
import { validateSpec, type DiagramSpec } from "../diagrams.js";

const clean = (s: string) =>
  s.replace(/[\r\n]+/g, " ").replace(/[|"#<>&]/g, (c) => "#" + c.charCodeAt(0) + ";");
export function toMermaid(spec: DiagramSpec): string {
  const lines = [
    "flowchart " + (spec.direction === "vertical" ? "TD" : "LR"),
    "  %% " + clean(spec.title),
  ];
  const names = new Map<string, string>();
  const used = new Set(spec.boxes.map((b) => b.id));
  for (const [i, b] of spec.boxes.entries()) {
    let id = b.id;
    if (
      !/^[a-zA-Z][\w-]*$/.test(id) ||
      /^(end|graph|subgraph|direction|class|style|click|linkStyle|flowchart|default|classDef|call)$/i.test(
        id,
      )
    ) {
      id = "node_" + i;
      while (used.has(id)) id += "_";
      used.add(id);
    }
    names.set(b.id, id);
    const label = clean(b.label);
    const shape =
      b.shape === "ellipse"
        ? `(("${label}"))`
        : b.shape === "diamond"
          ? `{"${label}"}`
          : `["${label}"]`;
    lines.push(`  ${id}${shape}`);
    lines.push(`  style ${id} fill:${b.fill},stroke:#1e1e1e`);
  }
  for (const c of spec.connectors) {
    if (c.noArrow && c.from === c.to) continue; // sequence lifeline
    const edge = c.dashed ? (c.noArrow ? "-.-" : "-.->") : c.noArrow ? "---" : "-->";
    const label = c.label ? clean(c.label) : "";
    const caption = label ? "|" + (/^[\w ]+$/.test(label) ? label : '"' + label + '"') + "|" : "";
    lines.push("  " + names.get(c.from) + " " + edge + caption + " " + names.get(c.to));
  }
  return lines.join("\n") + "\n";
}

if (
  process.argv[1]
    ?.split(/[\\/]/)
    .pop()
    ?.match(/^export-mermaid\.[tj]s$/)
) {
  const [specPath, outPath] = process.argv.slice(2);
  if (!specPath || !outPath) {
    console.error(
      "Usage: npx tsx scripts/diagrams/exports/export-mermaid.ts <spec.json> <out.mmd>",
    );
    process.exit(2);
  }
  const spec = validateSpec(JSON.parse(readFileSync(specPath, "utf8")));
  writeFileSync(outPath, toMermaid(spec));
  console.log(JSON.stringify({ ok: true, out: outPath }));
}
