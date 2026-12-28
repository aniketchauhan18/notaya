import { freshDirectory } from "../core/filesystem.js";
import { fontPath } from "../core/paths.js";
import { createRequire } from "node:module";
import type { ELK as Engine, ElkNode } from "elkjs/lib/elk-api.js";
const ELK: new () => Engine = createRequire(import.meta.url)("elkjs/lib/elk.bundled.js");
import { Resvg } from "@resvg/resvg-js";
import { parse } from "yaml";
import { z } from "zod";
import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import {
  audit,
  pixelAudit,
  textOverflows,
  renderPng,
  validateSpec,
  type DiagramSpec,
} from "./diagrams.js";
import { cycleSpec, treeSpec } from "./layouts.js";
import { toExcalidraw } from "./exports/export-excalidraw.js";
import { toMermaid } from "./exports/export-mermaid.js";
const text = z.string().trim().min(1);
const id = text.regex(/^[a-zA-Z][\w-]*$/);
const graph = z.object({
  title: text,
  alt: text,
  type: z.literal("flowchart").default("flowchart"),
  direction: z.enum(["horizontal", "vertical", "auto"]).default("auto"),
  nodes: z.array(z.object({ id, label: text })).min(1),
  edges: z.array(z.object({ from: id, to: id, label: text.optional() })),
});
type Graph = z.infer<typeof graph>;
function measure(label: string) {
  const xml = label.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  const box = new Resvg(
    '<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="100"><text y="60" font-family="Caveat" font-size="36">' +
      xml +
      "</text></svg>",
    { font: { fontFiles: [fontPath], loadSystemFonts: false } },
  ).getBBox();
  return Math.ceil(Math.max(180, (box?.width ?? label.length * 16) + 48));
}
function score(spec: DiagramSpec) {
  const segments = spec.connectors.flatMap((c) =>
    c.points.slice(1).map((p, i) => [p, c.points[i]]),
  );
  let cost = 0;
  for (const [a, b] of segments) {
    cost += 80 + Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    if (a.x === b.x)
      for (const [c, d] of segments)
        if (c.y === d.y && (a.x - c.x) * (a.x - d.x) < 0 && (c.y - a.y) * (c.y - b.y) < 0)
          cost += 3000;
  }
  return cost + Math.abs(spec.width! - 1.45 * spec.height!);
}
export async function layout(g: Graph) {
  const ids = new Set(g.nodes.map((n) => n.id));
  if (ids.size !== g.nodes.length || g.edges.some((e) => !ids.has(e.from) || !ids.has(e.to)))
    throw Error("Use unique node IDs and known endpoints");
  const elk = new ELK();
  const options: DiagramSpec[] = [];
  const colors = ["#a5d8ff", "#b2f2bb", "#ffec99", "#d0bfff"];
  const children = g.nodes.map((n) => ({
    id: n.id,
    width: Math.min(600, measure(n.label)),
    height: Math.max(104, Math.ceil(n.label.length / 34) * 48 + 42),
  }));
  const gap = Math.max(145, ...g.edges.map((e) => (e.label ? measure(e.label) + 20 : 0)));
  const titleWidth = measure(g.title) * 1.6;
  const failures = new Set<string>();
  for (let i = 0; i < 4; i++) {
    const direction =
      g.direction === "vertical" || (g.direction === "auto" && i % 2) ? "DOWN" : "RIGHT";
    const r: ElkNode = await elk.layout({
      id: "_root",
      children: structuredClone(children),
      edges: g.edges.map((e, j) => ({ id: "_" + j, sources: [e.from], targets: [e.to] })),
      layoutOptions: {
        "elk.algorithm": "layered",
        "elk.direction": direction,
        "elk.edgeRouting": "ORTHOGONAL",
        "elk.layered.spacing.nodeNodeBetweenLayers": String(gap + i * 20),
        "elk.spacing.nodeNode": String(90 + i * 25),
        "elk.layered.mergeEdges": "false",
      },
    });
    const width = Math.max(900, titleWidth, Math.ceil(r.width! + 100)),
      x = Math.round((width - r.width!) / 2);
    const point = (p: { x: number; y: number }) => ({
      x: x + Math.round(p.x),
      y: 140 + Math.round(p.y),
    });
    const spec: DiagramSpec = {
      title: g.title,
      direction: direction === "DOWN" ? "vertical" : "horizontal",
      alt: g.alt,
      width,
      height: Math.ceil(r.height! + 270),
      boxes: r.children!.map((b, j) => ({
        ...point({ x: b.x!, y: b.y! }),
        id: b.id,
        w: b.width!,
        h: b.height!,
        label: g.nodes.find((n) => n.id === b.id)!.label,
        fill: colors[j % 4],
      })),
      connectors: r.edges!.map((e) => {
        const s = e.sections![0];
        return {
          ...g.edges[Number(e.id.slice(1))],
          points: [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map(point),
        };
      }),
    };
    const issues = [...audit(spec), ...pixelAudit(spec), ...textOverflows(spec)];
    issues.forEach((f) => failures.add(f));
    if (!issues.length) options.push(spec);
  }
  if (!options.length)
    throw Error("Split the graph or shorten labels. " + [...failures].join(", "));
  return options.sort((a, b) => score(a) - score(b))[0];
}
export async function semantic(path: string, out: string) {
  const raw = parse(readFileSync(path, "utf8"));
  const specs: DiagramSpec[] = [];
  if (raw.type === "cycle")
    specs.push(
      cycleSpec(text.parse(raw.title), z.array(text).min(3).parse(raw.labels), text.parse(raw.alt)),
    );
  else if (raw.type === "tree") {
    const map = z.record(text, z.array(text)).parse(raw.children);
    const seen = new Set<string>();
    function visit(k: string) {
      if (seen.has(k)) throw Error("Repeated tree node " + k);
      seen.add(k);
      for (const child of map[k] ?? []) visit(child);
    }
    visit(text.parse(raw.root));
    if (Object.keys(map).some((k) => !seen.has(k))) throw Error("Disconnected tree");
    specs.push(treeSpec(text.parse(raw.title), raw.root, map, text.parse(raw.alt)));
  } else {
    const g = graph.parse(raw);
    if (g.nodes.length <= 12) specs.push(await layout(g));
    else {
      const edges = [...g.edges];
      while (edges.length) {
        const batch = edges.splice(0, 5);
        const ids = new Set(batch.flatMap((e) => [e.from, e.to]));
        specs.push(
          await layout({
            ...g,
            title: g.title + " (" + (specs.length + 1) + ")",
            nodes: g.nodes.filter((n) => ids.has(n.id)),
            edges: batch,
          }),
        );
      }
      if (g.nodes.some((n) => !specs.some((s) => s.boxes.some((b) => b.id === n.id))))
        throw Error("Connect isolated nodes before splitting");
    }
  }
  freshDirectory(out);
  for (const [i, s] of specs.entries()) {
    validateSpec(s);
    const base = join(out, "figure-" + (i + 1));
    renderPng(s, base + ".png");
    writeFileSync(base + ".spec.json", JSON.stringify(s, null, 2));
    writeFileSync(base + ".excalidraw", JSON.stringify(toExcalidraw(s)));
    writeFileSync(base + ".mmd", toMermaid(s));
  }
  return specs.length;
}
