// Compile an audited Notaya spec into native .excalidraw JSON.
// Inspired by github/awesome-copilot excalidraw-diagram-generator and
// coleam00 excalidraw-diagram-skill (editable output, bound arrows),
// but routes come from the audited spec, so no line crosses a box.
import { readFileSync, writeFileSync } from "node:fs";
import { centerSpec, edgeLabelPos, validateSpec, type DiagramSpec } from "../diagrams.js";

type El = Record<string, unknown>;
let seed = 7;
const nextSeed = () => (seed = (seed * 48271) % 2147483647);

function base(id: string, type: string, x: number, y: number, w: number, h: number): El {
  return {
    id,
    type,
    x,
    y,
    width: w,
    height: h,
    angle: 0,
    strokeColor: "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    index: null,
    roundness: { type: 3 },
    seed: nextSeed(),
    version: 1,
    versionNonce: nextSeed(),
    isDeleted: false,
    boundElements: [],
    updated: 1,
    link: null,
    locked: false,
  };
}

function textEl(
  id: string,
  x: number,
  y: number,
  w: number,
  text: string,
  fontSize: number,
  containerId: string | null,
): El {
  const lines = text.split("\n").length;
  return {
    ...base(id, "text", x, y, w, lines * fontSize * 1.25),
    strokeColor: "#1e1e1e",
    roundness: null,
    fontSize,
    fontFamily: 5,
    text,
    rawText: text,
    textAlign: "center",
    verticalAlign: containerId ? "middle" : "top",
    containerId,
    originalText: text,
    lineHeight: 1.25,
  };
}

export function toExcalidraw(rawSpec: DiagramSpec): object {
  seed = 7;
  const spec = centerSpec(rawSpec);
  const elements: El[] = [];
  const boxes = new Map<string, El>();
  const used = new Set(spec.boxes.map((b) => b.id));
  function allocate(name: string) {
    let id = name;
    for (let i = 1; used.has(id); i++) id = name + "-" + i;
    used.add(id);
    return id;
  }

  elements.push(textEl(allocate("title"), 0, 20, spec.width ?? 1600, spec.title, 36, null));

  for (const [i, c] of (spec.containers ?? []).entries()) {
    const el = base(allocate(`container-${i}`), "rectangle", c.x, c.y, c.w, c.h);
    el.backgroundColor = c.fill;
    el.strokeColor = c.border;
    el.strokeStyle = "dashed";
    elements.push(el);
    elements.push(textEl(allocate(`container-${i}-label`), c.x, c.y + 8, c.w, c.label, 20, null));
  }

  for (const b of spec.boxes) {
    const type =
      b.shape === "ellipse" ? "ellipse" : b.shape === "diamond" ? "diamond" : "rectangle";
    const el = base(b.id, type, b.x, b.y, b.w, b.h);
    el.backgroundColor = b.fill;
    const textId = allocate(b.id + "-text");
    el.boundElements = [{ id: textId, type: "text" }];
    elements.push(el);
    boxes.set(b.id, el);
    elements.push(textEl(textId, b.x + 10, b.y + b.h / 2 - 20, b.w - 20, b.label, 24, b.id));
  }

  for (const [i, c] of spec.connectors.entries()) {
    const [p0] = c.points;
    const points = c.points.map((p) => [p.x - p0.x, p.y - p0.y]);
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const el = base(
      allocate(`arrow-${i}`),
      "arrow",
      p0.x,
      p0.y,
      Math.max(...xs) - Math.min(...xs),
      Math.max(...ys) - Math.min(...ys),
    );
    el.roundness = null;
    el.strokeColor = c.color ?? "#1e1e1e";
    el.points = points;
    el.lastCommittedPoint = null;
    el.startBinding = boxes.has(c.from)
      ? { elementId: c.from, focus: 0, gap: 4, fixedPoint: null }
      : null;
    el.endBinding = boxes.has(c.to)
      ? { elementId: c.to, focus: 0, gap: 4, fixedPoint: null }
      : null;
    el.startArrowhead = null;
    el.endArrowhead = c.noArrow ? null : "arrow";
    if (c.dashed) el.strokeStyle = "dashed";
    if (c.noArrow && c.from === c.to) {
      el.type = "line";
      el.startBinding = el.endBinding = null;
    } else
      for (const id of new Set([c.from, c.to])) {
        const box = boxes.get(id);
        if (box) (box.boundElements as unknown[]).push({ id: el.id, type: "arrow" });
      }
    elements.push(el);
    if (c.label) {
      const { x, y, w } = edgeLabelPos(c, spec.boxes, spec.width);
      elements.push(textEl(allocate(`arrow-${i}-label`), x - w / 2, y - 25, w, c.label, 20, null));
    }
  }

  if (spec.footer) {
    elements.push(
      textEl(
        allocate("footer"),
        0,
        (spec.height ?? 920) - 70,
        spec.width ?? 1600,
        spec.footer,
        24,
        null,
      ),
    );
  }

  return {
    type: "excalidraw",
    version: 2,
    source: "https://excalidraw.com",
    elements,
    appState: { gridSize: 20, viewBackgroundColor: "#ffffff" },
    files: {},
  };
}

if (
  process.argv[1]
    ?.split(/[\\/]/)
    .pop()
    ?.match(/^export-excalidraw\.[tj]s$/)
) {
  const [specPath, outPath] = process.argv.slice(2);
  if (!specPath || !outPath) {
    console.error(
      "Usage: npx tsx scripts/diagrams/exports/export-excalidraw.ts <spec.json> <out.excalidraw>",
    );
    process.exit(2);
  }
  const spec = validateSpec(JSON.parse(readFileSync(specPath, "utf8")));
  writeFileSync(outPath, JSON.stringify(toExcalidraw(spec), null, 2) + "\n");
  console.log(JSON.stringify({ ok: true, out: outPath }));
}
