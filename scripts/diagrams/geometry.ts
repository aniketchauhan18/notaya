import type { Box, Point, Connector, DiagramSpec } from "./types.js";
import { textOverflows } from "./text-measurement.js";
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
  width = 1600,
): { x: number; y: number; w: number; h: number; collides: boolean } {
  const w = (c.label ?? "").length * 30 * 0.38 + 16;
  const h = 36;
  let best = { x: 0, y: 0, len: -1, vertical: false };
  for (let i = 0; i + 1 < c.points.length; i++) {
    const a = c.points[i],
      b = c.points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > best.len)
      best = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, len, vertical: a.x === b.x };
  }
  const candidates: { x: number; y: number }[] = [];
  // Keep labels beside a vertical run, including in editors with transparent text backgrounds.
  if (best.vertical) {
    const side = best.x < width / 2 ? -1 : 1;
    for (const dy of [h / 3, -h / 2, h])
      for (const sign of [side, -side]) {
        const x = best.x + sign * (w / 2 + 14);
        if (x - w / 2 >= 12 && x + w / 2 <= width - 12) candidates.push({ x, y: best.y + dy });
      }
  }
  for (const dy of [-26, 34, -52, 60])
    for (const dx of [0, -60, 60, -120, 120]) candidates.push({ x: best.x + dx, y: best.y + dy });
  for (const cand of candidates) {
    const hit = boxes.some(
      (b) =>
        cand.x + w / 2 > b.x &&
        cand.x - w / 2 < b.x + b.w &&
        cand.y > b.y &&
        cand.y - h < b.y + b.h,
    );
    if (!hit) return { ...cand, w, h, collides: false };
  }
  return { ...candidates[0], w, h, collides: true };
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
    if (c.label && edgeLabelPos(c, spec.boxes, spec.width).collides)
      errors.push(
        `edge label "${c.label}" on ${c.from}->${c.to} collides with a box; move boxes or shorten label`,
      );
  // A shared endpoint or a T junction is not an interior crossing.
  const between = (value: number, a: number, b: number) =>
    Math.min(a, b) < value && value < Math.max(a, b);
  const segs: { id: string; a: Point; b: Point }[] = [];
  for (const c of spec.connectors)
    for (let i = 0; i + 1 < c.points.length; i++)
      segs.push({ id: `${c.from}->${c.to}`, a: c.points[i], b: c.points[i + 1] });
  for (let i = 0; i < segs.length; i++)
    for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i],
        t = segs[j];
      const [h, v] = s.a.y === s.b.y ? [s, t] : [t, s];
      if (
        h.a.y === h.b.y &&
        v.a.x === v.b.x &&
        between(v.a.x, h.a.x, h.b.x) &&
        between(h.a.y, v.a.y, v.b.y)
      )
        errors.push(`connectors ${s.id} and ${t.id} cross at (${v.a.x}, ${h.a.y})`);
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
