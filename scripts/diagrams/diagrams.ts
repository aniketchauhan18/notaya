import { fontPath } from "../core/paths.js";
// Notaya diagram generator: spec JSON -> Excalidraw-style SVG -> PNG (resvg)
// Routing rules: elbow connectors, separate lanes, feedback outside, no line over any box.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import roughImport from "roughjs";
// roughjs ships incomplete types for generator mode
const rough = roughImport as unknown as { generator: () => any };
import { Resvg } from "@resvg/resvg-js";

import type { DiagramSpec } from "./types.js";
import { fitLabel } from "./text-measurement.js";
import { centerSpec, fitHeight, edgeLabelPos, audit, pixelAudit } from "./geometry.js";
import { validateSpec } from "./validation.js";
export * from "./types.js";
export * from "./geometry.js";
export * from "./text-measurement.js";
export * from "./validation.js";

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
  parts.push();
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
      parts.push(
        roughPath(
          gen.polygon(
            [
              [box.x + d, box.y],
              [box.x + box.w - d, box.y],
              [box.x + box.w, box.y + box.h / 2],
              [box.x + box.w - d, box.y + box.h],
              [box.x + d, box.y + box.h],
              [box.x, box.y + box.h / 2],
            ],
            opts,
          ),
        ),
      );
    } else if (box.shape === "parallelogram") {
      const d = box.w * 0.16;
      parts.push(
        roughPath(
          gen.polygon(
            [
              [box.x + d, box.y],
              [box.x + box.w, box.y],
              [box.x + box.w - d, box.y + box.h],
              [box.x, box.y + box.h],
            ],
            opts,
          ),
        ),
      );
    } else if (box.shape === "cloud") {
      const pts: [number, number][] = [];
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const bump = 1 + 0.09 * Math.sin(a * 5);
        pts.push([
          box.x + box.w / 2 + (box.w / 2) * bump * Math.cos(a),
          box.y + box.h / 2 + (box.h / 2) * bump * Math.sin(a),
        ]);
      }
      parts.push(roughPath(gen.polygon(pts, opts)));
    } else if (box.shape === "person") {
      const r = box.h * 0.2;
      parts.push(roughPath(gen.ellipse(box.x + box.w / 2, box.y + r + 6, r * 2, r * 2, opts)));
      parts.push(
        roughPath(
          gen.ellipse(box.x + box.w / 2, box.y + box.h * 0.78, box.w * 0.72, box.h * 0.5, opts),
        ),
      );
    } else if (box.shape === "document") {
      const f = box.w * 0.2;
      parts.push(
        roughPath(
          gen.polygon(
            [
              [box.x, box.y],
              [box.x + box.w - f, box.y],
              [box.x + box.w, box.y + f],
              [box.x + box.w, box.y + box.h],
              [box.x, box.y + box.h],
            ],
            opts,
          ),
        ),
      );
      parts.push(
        roughPath(
          gen.polygon(
            [
              [box.x + box.w - f, box.y],
              [box.x + box.w - f, box.y + f],
              [box.x + box.w, box.y + f],
            ],
            opts,
          ),
        ),
      );
    } else if (box.shape === "cube") {
      const o = Math.min(box.w, box.h) * 0.24;
      parts.push(roughPath(gen.rectangle(box.x + o, box.y, box.w - o, box.h - o, opts)));
      parts.push(roughPath(gen.rectangle(box.x, box.y + o, box.w - o, box.h - o, opts)));
      parts.push(roughPath(gen.line(box.x, box.y + o, box.x + o, box.y, opts)));
      parts.push(roughPath(gen.line(box.x + box.w - o, box.y + o, box.x + box.w, box.y, opts)));
      parts.push(
        roughPath(
          gen.line(box.x + box.w - o, box.y + box.h, box.x + box.w, box.y + box.h - o, opts),
        ),
      );
    } else if (box.shape === "stacked") {
      parts.push(roughPath(gen.rectangle(box.x + 22, box.y - 14, box.w - 22, box.h - 6, opts)));
      parts.push(roughPath(gen.rectangle(box.x + 11, box.y - 7, box.w - 11, box.h - 3, opts)));
      parts.push(roughPath(gen.rectangle(box.x, box.y, box.w, box.h, opts)));
    } else if (box.shape === "stadium") {
      const pts: [number, number][] = [];
      const r = box.h / 2;
      for (let i = 0; i <= 16; i++) {
        const a = -Math.PI / 2 + (i / 16) * Math.PI;
        pts.push([box.x + box.w - r + r * Math.cos(a), box.y + r + r * Math.sin(a)]);
      }
      for (let i = 0; i <= 16; i++) {
        const a = Math.PI / 2 + (i / 16) * Math.PI;
        pts.push([box.x + r + r * Math.cos(a), box.y + r + r * Math.sin(a)]);
      }
      parts.push(roughPath(gen.polygon(pts, opts)));
    } else parts.push(roughPath(gen.rectangle(box.x, box.y, box.w, box.h, opts)));
    if (box.shape === "uml") {
      // UML class: name centred on top, divider, members left-aligned
      const raw = box.label.split("\n");
      const fs = 30;
      parts.push(
        `<text x="${box.x + box.w / 2}" y="${box.y + 42}" text-anchor="middle" font-family="Caveat" font-size="34" font-weight="bold" fill="#1e1e1e">${esc(raw[0])}</text>`,
      );
      parts.push(
        `<line x1="${box.x + 6}" y1="${box.y + 58}" x2="${box.x + box.w - 6}" y2="${box.y + 58}" stroke="#1e1e1e" stroke-width="2"/>`,
      );
      raw.slice(1).forEach((line, i) => {
        parts.push(
          `<text x="${box.x + 22}" y="${box.y + 98 + i * 38}" text-anchor="start" font-family="Caveat" font-size="${fs}" fill="#1e1e1e">${esc(line)}</text>`,
        );
      });
      continue;
    }
    const { lines, fontSize } = fitLabel(box.label, box.w, box.h, box.shape);
    const labelShift =
      box.shape === "person"
        ? box.h * 0.3
        : box.shape === "cylinder"
          ? box.h * 0.1
          : box.shape === "cube"
            ? box.h * 0.12
            : 0;
    lines.forEach((line, i) => {
      const y =
        box.y +
        box.h / 2 +
        labelShift +
        (i - (lines.length - 1) / 2) * (fontSize * 1.05) +
        fontSize * 0.35;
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
        "Run: npx tsx scripts/environment/fetch-font.ts (the font binary is not committed to git).",
    );
}

export function renderPng(spec: DiagramSpec, outPng: string): void {
  const errors = [...audit(spec), ...pixelAudit(spec)];
  if (errors.length) throw new Error("Overlap audit failed:\n" + errors.join("\n"));
  const font = fontPath;
  assertFontExists(font);
  const svg = renderSvg(spec);
  mkdirSync(dirname(outPng), { recursive: true });
  writeFileSync(outPng.replace(/\.png$/, ".svg"), svg);
  const png = new Resvg(svg, {
    fitTo: { mode: "width", value: 2000 },
    background: "white",
    font: { fontFiles: [font], loadSystemFonts: false, defaultFontFamily: "Caveat" },
  })
    .render()
    .asPng();
  writeFileSync(outPng, png);
}

if (
  process.argv[1]
    ?.split(/[\\/]/)
    .pop()
    ?.match(/^diagrams\.[tj]s$/)
) {
  const [specPath, outPng] = process.argv.slice(2);
  if (!specPath || !outPng) {
    console.error("usage: tsx scripts/diagrams/diagrams.ts <spec.json> <out.png>");
    process.exit(2);
  }
  renderPng(validateSpec(JSON.parse(readFileSync(specPath, "utf8"))), outPng);
  console.log(JSON.stringify({ ok: true, out: outPng }));
}
