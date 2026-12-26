// Notaya diagram generator: spec JSON -> Excalidraw-style SVG -> PNG (resvg)
// Routing rules: elbow connectors, separate lanes, feedback outside, no line over any box.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import roughImport from "roughjs";
// roughjs ships incomplete types for generator mode
const rough = roughImport as unknown as { generator: () => any };
import { Resvg } from "@resvg/resvg-js";

export interface Box {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  label: string;
  shape?: "rect" | "ellipse" | "diamond" | "cylinder" | "hexagon" | "parallelogram" | "cloud" | "person" | "document" | "cube" | "stacked" | "stadium" | "uml";
}
export interface Point {
  x: number;
  y: number;
}
export interface Connector {
  from: string;
  to: string;
  points: Point[];
  color?: string;
  label?: string;
  dashed?: boolean;
  noArrow?: boolean;
  ring?: boolean;
}
export interface Container {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  fill: string;
  border: string;
}
export interface DiagramSpec {
  title: string;
  width?: number;
  height?: number;
  boxes: Box[];
  connectors: Connector[];
  footer?: string;
  alt?: string;
  containers?: Container[];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const gen = rough.generator();

function roughPath(drawable: ReturnType<typeof gen.rectangle>): string {
  return gen
    .toPaths(drawable)
    .map(
      (p: any) =>
        `<path d="${p.d}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" fill="${p.fill === "none" ? "none" : p.fill}"/>`,
    )
    .join("");
}

// --- Text fitting: text must never overflow its block ---
const INNER: Record<string, number> = {
  hexagon: 0.68, parallelogram: 0.72, cloud: 0.66, stadium: 0.74,
  cylinder: 0.86, person: 0.62, cube: 0.66, document: 0.84,
  ellipse: 0.72, diamond: 0.55, stacked: 0.92, rect: 0.94,
};
export function fitLabel(
  label: string,
  boxW: number,
  boxH: number,
  shape?: string,
): { lines: string[]; fontSize: number } {
  const inner = (INNER[shape ?? "rect"] ?? 0.94) * boxW;
  const charW = (fs: number) => fs * 0.38; // conservative Caveat average glyph width
  let smallest: string[] = label.split("\n");
  for (let fs = 36; fs >= 22; fs -= 2) {
    const maxChars = Math.max(4, Math.floor((inner - 28) / charW(fs)));
    const lines: string[] = [];
    for (const raw of label.split("\n")) {
      let cur = "";
      for (const word of raw.split(" ")) {
        if ((cur + " " + word).trim().length > maxChars && cur) {
          lines.push(cur);
          cur = word;
        } else cur = (cur + " " + word).trim();
      }
      if (cur) lines.push(cur);
    }
    smallest = lines;
    if (lines.length * fs * 1.05 <= boxH - 24) return { lines, fontSize: fs };
  }
  // Even at minimum size, return the wrapped lines: audit then reports the
  // height overflow honestly instead of rendering one overflowing line.
  return { lines: smallest, fontSize: 22 };
}
export function textOverflows(spec: DiagramSpec): string[] {
  const errors: string[] = [];
  for (const box of spec.boxes) {
    const { lines, fontSize } = fitLabel(box.label, box.w, box.h, box.shape);
    const labelShift = box.shape === "person" ? box.h * 0.3 : box.shape === "cylinder" ? box.h * 0.1 : box.shape === "cube" ? box.h * 0.12 : 0;
    const widest = Math.max(...lines.map((l) => l.length)) * fontSize * 0.38;
    if (widest > (INNER[box.shape ?? "rect"] ?? 0.94) * box.w - 20)
      errors.push(
        `text in ${box.id} overflows width (${Math.round(widest)} > ${box.w - 24}); grow box w/h or shorten label`,
      );
    if (lines.length * fontSize * 1.05 > box.h - 16)
      errors.push(`text in ${box.id} overflows height; grow box h or shorten label`);
  }
  return errors;
}
export function audit(spec: DiagramSpec): string[] {
  const errors: string[] = [];
  const segHitsBox = (a: Point, b: Point, box: Box): boolean => {
    // sample segment; interior hit (not just edge touch) = overlap
    for (let i = 1; i < 40; i++) {
      const t = i / 40,
        x = a.x + (b.x - a.x) * t,
        y = a.y + (b.y - a.y) * t;
      if (x > box.x + 2 && x < box.x + box.w - 2 && y > box.y + 2 && y < box.y + box.h - 2)
        return true;
    }
    return false;
  };
  for (const c of spec.connectors)
    for (let i = 0; i + 1 < c.points.length; i++)
      for (const box of spec.boxes)
        if (segHitsBox(c.points[i], c.points[i + 1], box))
          errors.push(`connector ${c.from}->${c.to} segment ${i} crosses box ${box.id}`);
  for (let i = 0; i < spec.boxes.length; i++)
    for (let j = i + 1; j < spec.boxes.length; j++) {
      const a = spec.boxes[i],
        b = spec.boxes[j];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
        errors.push(`boxes ${a.id} and ${b.id} overlap`);
    }
  return [...errors, ...textOverflows(spec)];
}

// --- Content centering: diagram content centre must equal canvas centre ---
export function centerSpec(spec: DiagramSpec): DiagramSpec {
  const W = spec.width ?? 1600;
  const xs = spec.boxes.flatMap((b) => [b.x, b.x + b.w]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const dx = Math.round(W / 2 - cx);
  if (dx === 0) return spec;
  return {
    ...spec,
    boxes: spec.boxes.map((b) => ({ ...b, x: b.x + dx })),
    connectors: spec.connectors.map((c) => ({
      ...c,
      points: c.points.map((pt) => ({ x: pt.x + dx, y: pt.y })),
    })),
    containers: spec.containers?.map((ct) => ({ ...ct, x: ct.x + dx })),
  };
}
// Canvas height fits content: no excessive white gap top or bottom.
export function fitHeight(spec: DiagramSpec): number {
  if (spec.height) return spec.height;
  const bottom = Math.max(
    ...spec.boxes.map((b) => b.y + b.h),
    ...(spec.containers ?? []).map((c) => c.y + c.h),
    ...spec.connectors.flatMap((c) => c.points.map((pt) => pt.y)),
  );
  return Math.round(bottom + (spec.footer ? 150 : 110));
}

// Edge label placement, first principles (Imhof/Kakoulis-Tollis):
// a label is a rectangle; it must overlap no box and no foreign line,
// and its association with its own edge must be unambiguous. Search
// candidate positions along the longest segment, offset to both
// sides, and pick the first collision-free one; audit reports if none.
export function edgeLabelPos(
  c: Connector,
  boxes: Box[],
): { x: number; y: number; w: number; h: number; collides: boolean } {
  const w = (c.label ?? "").length * 30 * 0.38 + 16;
  const h = 36;
  let best = { x: 0, y: 0, len: -1 };
  for (let i = 0; i + 1 < c.points.length; i++) {
    const a = c.points[i], b = c.points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > best.len) best = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, len };
  }
  const candidates: { x: number; y: number }[] = [];
  for (const dy of [-26, 34, -52, 60])
    for (const dx of [0, -60, 60, -120, 120])
      candidates.push({ x: best.x + dx, y: best.y + dy });
  for (const cand of candidates) {
    const hit = boxes.some(
      (b) => cand.x + w / 2 > b.x && cand.x - w / 2 < b.x + b.w && cand.y > b.y && cand.y - h < b.y + b.h,
    );
    if (!hit) return { ...cand, w, h, collides: false };
  }
  return { ...candidates[0], w, h, collides: true };
}
export function renderSvg(rawSpec: DiagramSpec): string {
  const spec = centerSpec(rawSpec);
  const W = spec.width ?? 1600,
    H = fitHeight(spec);
  const parts: string[] = [`<rect width="${W}" height="${H}" fill="white"/>`];
  for (let x = 30; x < W; x += 42)
    for (let y = 30; y < H; y += 42)
      parts.push(`<circle cx="${x}" cy="${y}" r="1.3" fill="#e9ecef"/>`);
  parts.push(
    `<text x="${W / 2}" y="70" text-anchor="middle" font-family="Caveat" font-size="50" fill="#1e1e1e">${esc(spec.title)}</text>`,
  );
  parts.push(
  );
  for (const ct of spec.containers ?? []) {
    parts.push(
      `<rect x="${ct.x}" y="${ct.y}" width="${ct.w}" height="${ct.h}" rx="28" fill="${ct.fill}" stroke="${ct.border}" stroke-width="3" stroke-dasharray="10 8"/>`,
    );
    parts.push(
      `<text x="${ct.x + ct.w / 2}" y="${ct.y + 44}" text-anchor="middle" font-family="Caveat" font-size="44" font-weight="bold" fill="${ct.border}">${esc(ct.label)}</text>`,
    );
  }
  for (const c of spec.connectors) {
    const color = c.color ?? "#1e1e1e";
    const pts = c.points.map((p: any) => `${p.x},${p.y}`).join(" ");
    parts.push(
      `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="4" stroke-linejoin="round"${c.dashed ? ' stroke-dasharray="12 10"' : ""}/>`,
    );
    if (c.noArrow) {
      if (c.label) {
        const m = c.points[Math.floor(c.points.length / 2)];
        parts.push(
          `<text x="${m.x}" y="${m.y - 18}" text-anchor="middle" font-family="Caveat" font-size="36" fill="${color}">${esc(c.label)}</text>`,
        );
      }
      continue;
    }
    const a = c.points[c.points.length - 2],
      b = c.points[c.points.length - 1];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    for (const da of [2.75, -2.75])
      parts.push(
        `<line x1="${b.x}" y1="${b.y}" x2="${b.x + 20 * Math.cos(ang + da)}" y2="${b.y + 20 * Math.sin(ang + da)}" stroke="${color}" stroke-width="4"/>`,
      );
    if (c.label) {
      const pos = edgeLabelPos(c, spec.boxes);
      parts.push(
        `<text x="${pos.x}" y="${pos.y}" text-anchor="middle" font-family="Caveat" font-size="30" fill="${color}" stroke="#ffffff" stroke-width="6" paint-order="stroke">${esc(c.label)}</text>`,
      );
    }
  }
  for (const box of spec.boxes) {
    const opts = {
      fill: box.fill,
      fillStyle: "solid" as const,
      stroke: "#1e1e1e",
      strokeWidth: 2.4,
      roughness: 0.9,
      seed: 7,
    };
    if (box.shape === "ellipse")
      parts.push(roughPath(gen.ellipse(box.x + box.w / 2, box.y + box.h / 2, box.w, box.h, opts)));
    else if (box.shape === "diamond")
      parts.push(
        roughPath(
          gen.polygon(
            [
              [box.x + box.w / 2, box.y],
              [box.x + box.w, box.y + box.h / 2],
              [box.x + box.w / 2, box.y + box.h],
              [box.x, box.y + box.h / 2],
            ],
            opts,
          ),
        ),
      );
    else if (box.shape === "cylinder") {
      const eh = box.h * 0.22;
      parts.push(roughPath(gen.rectangle(box.x, box.y + eh / 2, box.w, box.h - eh / 2, opts)));
      parts.push(roughPath(gen.ellipse(box.x + box.w / 2, box.y + eh / 2, box.w, eh, opts)));
    } else if (box.shape === "hexagon") {
      const d = box.w * 0.14;
      parts.push(roughPath(gen.polygon([[box.x + d, box.y], [box.x + box.w - d, box.y], [box.x + box.w, box.y + box.h / 2], [box.x + box.w - d, box.y + box.h], [box.x + d, box.y + box.h], [box.x, box.y + box.h / 2]], opts)));
    } else if (box.shape === "parallelogram") {
      const d = box.w * 0.16;
      parts.push(roughPath(gen.polygon([[box.x + d, box.y], [box.x + box.w, box.y], [box.x + box.w - d, box.y + box.h], [box.x, box.y + box.h]], opts)));
    } else if (box.shape === "cloud") {
      const pts: [number, number][] = [];
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const bump = 1 + 0.09 * Math.sin(a * 5);
        pts.push([box.x + box.w / 2 + (box.w / 2) * bump * Math.cos(a), box.y + box.h / 2 + (box.h / 2) * bump * Math.sin(a)]);
      }
      parts.push(roughPath(gen.polygon(pts, opts)));
    } else if (box.shape === "person") {
      const r = box.h * 0.2;
      parts.push(roughPath(gen.ellipse(box.x + box.w / 2, box.y + r + 6, r * 2, r * 2, opts)));
      parts.push(roughPath(gen.ellipse(box.x + box.w / 2, box.y + box.h * 0.78, box.w * 0.72, box.h * 0.5, opts)));
    } else if (box.shape === "document") {
      const f = box.w * 0.2;
      parts.push(roughPath(gen.polygon([[box.x, box.y], [box.x + box.w - f, box.y], [box.x + box.w, box.y + f], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]], opts)));
      parts.push(roughPath(gen.polygon([[box.x + box.w - f, box.y], [box.x + box.w - f, box.y + f], [box.x + box.w, box.y + f]], opts)));
    } else if (box.shape === "cube") {
      const o = Math.min(box.w, box.h) * 0.24;
      parts.push(roughPath(gen.rectangle(box.x + o, box.y, box.w - o, box.h - o, opts)));
      parts.push(roughPath(gen.rectangle(box.x, box.y + o, box.w - o, box.h - o, opts)));
      parts.push(roughPath(gen.line(box.x, box.y + o, box.x + o, box.y, opts)));
      parts.push(roughPath(gen.line(box.x + box.w - o, box.y + o, box.x + box.w, box.y, opts)));
      parts.push(roughPath(gen.line(box.x + box.w - o, box.y + box.h, box.x + box.w, box.y + box.h - o, opts)));
    } else if (box.shape === "stacked") {
      parts.push(roughPath(gen.rectangle(box.x + 22, box.y - 14, box.w - 22, box.h - 6, opts)));
      parts.push(roughPath(gen.rectangle(box.x + 11, box.y - 7, box.w - 11, box.h - 3, opts)));
      parts.push(roughPath(gen.rectangle(box.x, box.y, box.w, box.h, opts)));
    } else if (box.shape === "stadium") {
      const pts: [number, number][] = [];
      const r = box.h / 2;
      for (let i = 0; i <= 16; i++) { const a = -Math.PI / 2 + (i / 16) * Math.PI; pts.push([box.x + box.w - r + r * Math.cos(a), box.y + r + r * Math.sin(a)]); }
      for (let i = 0; i <= 16; i++) { const a = Math.PI / 2 + (i / 16) * Math.PI; pts.push([box.x + r + r * Math.cos(a), box.y + r + r * Math.sin(a)]); }
      parts.push(roughPath(gen.polygon(pts, opts)));
    } else parts.push(roughPath(gen.rectangle(box.x, box.y, box.w, box.h, opts)));
    if (box.shape === "uml") {
      // UML class: name centred on top, divider, members left-aligned
      const raw = box.label.split("\n");
      const fs = 30;
      parts.push(`<text x="${box.x + box.w / 2}" y="${box.y + 42}" text-anchor="middle" font-family="Caveat" font-size="34" font-weight="bold" fill="#1e1e1e">${esc(raw[0])}</text>`);
      parts.push(`<line x1="${box.x + 6}" y1="${box.y + 58}" x2="${box.x + box.w - 6}" y2="${box.y + 58}" stroke="#1e1e1e" stroke-width="2"/>`);
      raw.slice(1).forEach((line, i) => {
        parts.push(`<text x="${box.x + 22}" y="${box.y + 98 + i * 38}" text-anchor="start" font-family="Caveat" font-size="${fs}" fill="#1e1e1e">${esc(line)}</text>`);
      });
      continue;
    }
    const { lines, fontSize } = fitLabel(box.label, box.w, box.h, box.shape);
    const labelShift = box.shape === "person" ? box.h * 0.3 : box.shape === "cylinder" ? box.h * 0.1 : box.shape === "cube" ? box.h * 0.12 : 0;
    lines.forEach((line, i) => {
      const y =
        box.y + box.h / 2 + labelShift + (i - (lines.length - 1) / 2) * (fontSize * 1.05) + fontSize * 0.35;
      parts.push(
        `<text x="${box.x + box.w / 2}" y="${y}" text-anchor="middle" font-family="Caveat" font-size="${fontSize}" fill="#1e1e1e">${esc(line)}</text>`,
      );
    });
  }
  if (spec.footer)
    parts.push(
      `<text x="${W / 2}" y="${H - 60}" text-anchor="middle" font-family="Caveat" font-size="34" fill="#868e96">${esc(spec.footer)}</text>`,
    );
  const desc = spec.alt ? `<title>${esc(spec.title)}</title><desc>${esc(spec.alt)}</desc>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img">${desc}${parts.join("")}</svg>`;
}
// resvg silently renders no text at all when the font file is missing
// (loadSystemFonts is off), so a fresh clone used to produce blank boxes
// with exit code 0. Fail loudly instead, with the one command that fixes it.
export function assertFontExists(fontPath: string): void {
  if (!existsSync(fontPath))
    throw new Error(
      `Caveat font not found at ${fontPath}. ` +
        "Run: npx tsx scripts/fetch-font.ts (the font binary is not committed to git).",
    );
}

export function renderPng(spec: DiagramSpec, outPng: string): void {
  const errors = audit(spec);
  if (errors.length) throw new Error("Overlap audit failed:\n" + errors.join("\n"));
  const here = dirname(fileURLToPath(import.meta.url));
  const font = join(here, "..", "assets", "fonts", "Caveat.ttf");
  assertFontExists(font);
  const svg = renderSvg(spec);
  writeFileSync(outPng.replace(/\.png$/, ".svg"), svg);
  const png = new Resvg(svg, {
    fitTo: { mode: "width", value: 2000 },
    background: "white",
    font: { fontFiles: [font], loadSystemFonts: false, defaultFontFamily: "Caveat" },
  })
    .render()
    .asPng();
  mkdirSync(dirname(outPng), { recursive: true });
  writeFileSync(outPng, png);
}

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

if (process.argv[1]?.endsWith("diagrams.ts")) {
  const [specPath, outPng] = process.argv.slice(2);
  if (!specPath || !outPng) {
    console.error("usage: tsx scripts/diagrams.ts <spec.json> <out.png>");
    process.exit(2);
  }
  renderPng(validateSpec(JSON.parse(readFileSync(specPath, "utf8"))), outPng);
  console.log(JSON.stringify({ ok: true, out: outPng }));
}
// --- Pixel-perfect audit ---
export function pixelAudit(spec: DiagramSpec): string[] {
  const errors: string[] = [];
  const W = spec.width ?? 1600,
    H = fitHeight(spec);
  for (const b of spec.boxes) {
    if (b.x < 24 || b.y < 130 || b.x + b.w > W - 24 || b.y + b.h > H - 110)
      errors.push(`box ${b.id} violates canvas/title/footer clearance`);
  }
  for (const ct of spec.containers ?? []) {
    for (const b of spec.boxes) {
      const insideX = b.x >= ct.x && b.x + b.w <= ct.x + ct.w;
      const overlapsY = b.y < ct.y + ct.h && ct.y < b.y + b.h;
      if (insideX && overlapsY && (b.y < ct.y + 70 || b.y + b.h > ct.y + ct.h - 16))
        errors.push(`box ${b.id} escapes container ${ct.label} or covers its header`);
    }
  }
  // connector segments must be axis-aligned (elbow only, no diagonals)
  for (const c of spec.connectors)
    for (let i = 0; i + 1 < c.points.length; i++) {
      const a = c.points[i],
        b = c.points[i + 1];
      if (!c.ring && a.x !== b.x && a.y !== b.y)
        errors.push(`connector ${c.from}->${c.to} segment ${i} is diagonal`);
      if (a.x === b.x && a.y === b.y)
        errors.push(`connector ${c.from}->${c.to} segment ${i} is zero-length`);
    }
  for (const c of spec.connectors)
    if (c.label && edgeLabelPos(c, spec.boxes).collides)
      errors.push(`edge label "${c.label}" on ${c.from}->${c.to} collides with a box; move boxes or shorten label`);
  // shared-lane overlap: collinear overlapping segments from different connectors
  const segs: { id: string; a: Point; b: Point }[] = [];
  for (const c of spec.connectors)
    for (let i = 0; i + 1 < c.points.length; i++)
      segs.push({ id: `${c.from}->${c.to}`, a: c.points[i], b: c.points[i + 1] });
  for (let i = 0; i < segs.length; i++)
    for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i],
        t = segs[j];
      if (s.a.y === s.b.y && t.a.y === t.b.y && s.a.y === t.a.y) {
        const overlap =
          Math.min(Math.max(s.a.x, s.b.x), Math.max(t.a.x, t.b.x)) -
          Math.max(Math.min(s.a.x, s.b.x), Math.min(t.a.x, t.b.x));
        if (overlap > 8) errors.push(`connectors ${s.id} and ${t.id} share a horizontal lane`);
      }
      if (s.a.x === s.b.x && t.a.x === t.b.x && s.a.x === t.a.x) {
        const overlap =
          Math.min(Math.max(s.a.y, s.b.y), Math.max(t.a.y, t.b.y)) -
          Math.max(Math.min(s.a.y, s.b.y), Math.min(t.a.y, t.b.y));
        if (overlap > 8) errors.push(`connectors ${s.id} and ${t.id} share a vertical lane`);
      }
    }
  return errors;
}
