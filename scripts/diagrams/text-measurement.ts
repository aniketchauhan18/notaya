import type { DiagramSpec } from "./types.js";
// --- Text fitting: text must never overflow its block ---
const INNER: Record<string, number> = {
  hexagon: 0.68,
  parallelogram: 0.72,
  cloud: 0.66,
  stadium: 0.74,
  cylinder: 0.86,
  person: 0.62,
  cube: 0.66,
  document: 0.84,
  ellipse: 0.72,
  diamond: 0.55,
  stacked: 0.92,
  rect: 0.94,
};
export function fitLabel(
  label: string,
  boxW: number,
  boxH: number,
  shape?: string,
): { lines: string[]; fontSize: number } {
  const inner = (INNER[shape ?? "rect"] ?? 0.94) * boxW;
  const charW = (fs: number) => fs * 0.38;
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
    const labelShift =
      box.shape === "person"
        ? box.h * 0.3
        : box.shape === "cylinder"
          ? box.h * 0.1
          : box.shape === "cube"
            ? box.h * 0.12
            : 0;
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
