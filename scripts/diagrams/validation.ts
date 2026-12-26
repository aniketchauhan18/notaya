import type { DiagramSpec } from "./types.js";
// Validate untrusted spec JSON before use: agents write specs by hand, so
// fail with a precise message instead of a stack trace deep in rendering.
export function validateSpec(raw: unknown): DiagramSpec {
  const spec = raw as DiagramSpec;
  if (!spec || typeof spec.title !== "string") throw new Error("spec.title (string) is required");
  if (!Array.isArray(spec.boxes) || spec.boxes.length === 0)
    throw new Error("spec.boxes must be a non-empty array");
  if (!Array.isArray(spec.connectors)) throw new Error("spec.connectors must be an array");
  const ids = new Set<string>();
  for (const b of spec.boxes) {
    if (!b.id || ids.has(b.id)) throw new Error(`box id missing or duplicated: ${b.id}`);
    ids.add(b.id);
    if (!(b.w > 0 && b.h > 0)) throw new Error(`box ${b.id} needs positive w/h`);
  }
  for (const c of spec.connectors) {
    if (!ids.has(c.from) || !ids.has(c.to))
      throw new Error(`connector ${c.from}->${c.to} references an unknown box`);
    if (!Array.isArray(c.points) || c.points.length < 2)
      throw new Error(`connector ${c.from}->${c.to} needs at least 2 points`);
  }
  return spec;
}
