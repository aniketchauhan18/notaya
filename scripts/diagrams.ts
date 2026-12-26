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
  shape?: "rect" | "ellipse" | "diamond";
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
export function fitLabel(
  label: string,
  boxW: number,
  boxH: number,
): { lines: string[]; fontSize: number } {
  const charW = (fs: number) => fs * 0.36; // conservative Caveat average glyph width
  let smallest: string[] = label.split("\n");
  for (let fs = 42; fs >= 26; fs -= 2) {
    const maxChars = Math.max(4, Math.floor((boxW - 36) / charW(fs)));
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
  return { lines: smallest, fontSize: 26 };
}
export function textOverflows(spec: DiagramSpec): string[] {
  const errors: string[] = [];
  for (const box of spec.boxes) {
    const { lines, fontSize } = fitLabel(box.label, box.w, box.h);
    const widest = Math.max(...lines.map((l) => l.length)) * fontSize * 0.36;
    if (widest > box.w - 24)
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
export function renderSvg(rawSpec: DiagramSpec): string {
  const spec = centerSpec(rawSpec);
  const W = spec.width ?? 1600,
    H = fitHeight(spec);
  const parts: string[] = [`<rect width="${W}" height="${H}" fill="white"/>`];
  for (let x = 30; x < W; x += 42)
    for (let y = 30; y < H; y += 42)
      parts.push(`<circle cx="${x}" cy="${y}" r="1.6" fill="#e3e3e3"/>`);
  parts.push(
    `<text x="${W / 2}" y="70" text-anchor="middle" font-family="Caveat" font-size="58" fill="#1e1e1e">${esc(spec.title)}</text>`,
  );
  parts.push(
    `<line x1="${W / 2 - 330}" y1="96" x2="${W / 2 + 330}" y2="96" stroke="#e03131" stroke-width="4"/>`,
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
        `<line x1="${b.x}" y1="${b.y}" x2="${b.x + 28 * Math.cos(ang + da)}" y2="${b.y + 28 * Math.sin(ang + da)}" stroke="${color}" stroke-width="4"/>`,
      );
    if (c.label) {
      const m = {
        x: c.points.reduce((t, q) => t + q.x, 0) / c.points.length,
        y: Math.min(...c.points.map((q) => q.y)),
      };
      parts.push(
        `<text x="${m.x}" y="${m.y - 18}" text-anchor="middle" font-family="Caveat" font-size="36" fill="${color}">${esc(c.label)}</text>`,
      );
    }
  }
  for (const box of spec.boxes) {
    const opts = {
      fill: box.fill,
      fillStyle: "solid" as const,
      stroke: "#1e1e1e",
      strokeWidth: 3,
      roughness: 1.1,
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
    else parts.push(roughPath(gen.rectangle(box.x, box.y, box.w, box.h, opts)));
    const { lines, fontSize } = fitLabel(box.label, box.w, box.h);
    lines.forEach((line, i) => {
      const y =
        box.y + box.h / 2 + (i - (lines.length - 1) / 2) * (fontSize * 1.05) + fontSize * 0.35;
      parts.push(
        `<text x="${box.x + box.w / 2}" y="${y}" text-anchor="middle" font-family="Caveat" font-size="${fontSize}" fill="#1e1e1e">${esc(line)}</text>`,
      );
    });
  }
  if (spec.footer)
    parts.push(
      `<text x="${W / 2}" y="${H - 60}" text-anchor="middle" font-family="Caveat" font-size="46" fill="#1971c2">${esc(spec.footer)}</text>`,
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
      if (a.x !== b.x && a.y !== b.y)
        errors.push(`connector ${c.from}->${c.to} segment ${i} is diagonal`);
      if (a.x === b.x && a.y === b.y)
        errors.push(`connector ${c.from}->${c.to} segment ${i} is zero-length`);
    }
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
