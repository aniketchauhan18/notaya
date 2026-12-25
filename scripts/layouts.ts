// Layout helpers: generate box positions for common shapes so agents do
// not hand-place every box. Output is a normal DiagramSpec; the audit
// remains the single source of truth for routing correctness.
import type { Box, Connector, DiagramSpec } from "./diagrams.js";

const FILLS = ["#a5d8ff", "#d0bfff", "#ffc9c9", "#ffec99", "#b2f2bb", "#99e9f2"];

// Points on the facing edges of two boxes, so the segment between them
// never crosses either box interior.
function edgePoints(a: Box, b: Box) {
  const ax = a.x + a.w / 2,
    ay = a.y + a.h / 2,
    bx = b.x + b.w / 2,
    by = b.y + b.h / 2;
  const dx = bx - ax,
    dy = by - ay;
  const t = (box: Box) =>
    Math.min(dx !== 0 ? box.w / 2 / Math.abs(dx) : 1, dy !== 0 ? box.h / 2 / Math.abs(dy) : 1);
  const ta = t(a),
    tb = t(b);
  return [
    { x: Math.round(ax + dx * ta), y: Math.round(ay + dy * ta) },
    { x: Math.round(bx - dx * tb), y: Math.round(by - dy * tb) },
  ];
}

// Ring layout for cycles (Krebs, Calvin, life cycles). Connectors run
// box to box along the ring; labels stay inside boxes.
export function cycleSpec(title: string, labels: string[], alt?: string): DiagramSpec {
  const cx = 800,
    cy = 540,
    r = 330;
  const boxes: Box[] = labels.map((label, i) => {
    const a = (i / labels.length) * Math.PI * 2 - Math.PI / 2;
    return {
      id: `n${i}`,
      x: Math.round(cx + r * Math.cos(a) - 95),
      y: Math.round(cy + r * Math.sin(a) - 42),
      w: 190,
      h: 84,
      fill: FILLS[i % FILLS.length],
      label,
    };
  });
  const connectors: Connector[] = boxes.map((b, i) => {
    const next = boxes[(i + 1) % boxes.length];
    return {
      from: b.id,
      to: next.id,
      points: edgePoints(b, next),
    };
  });
  return { title, alt, boxes, connectors };
}

// Tree layout for taxonomy and argument maps. Input is parent -> children.
export function treeSpec(
  title: string,
  root: string,
  children: Record<string, string[]>,
  alt?: string,
): DiagramSpec {
  const boxes: Box[] = [];
  const connectors: Connector[] = [];
  let leaf = 0;
  const place = (label: string, depth: number): Box => {
    const kids = children[label] ?? [];
    const kidBoxes = kids.map((k) => place(k, depth + 1));
    const y =
      kidBoxes.length > 0
        ? (kidBoxes[0].y + kidBoxes[kidBoxes.length - 1].y) / 2
        : 180 + leaf++ * 130;
    const box: Box = {
      id: label,
      x: 80 + depth * 360,
      y: Math.round(y),
      w: 240,
      h: 90,
      fill: FILLS[depth % FILLS.length],
      label,
    };
    boxes.push(box);
    for (const kid of kidBoxes) {
      connectors.push({
        from: label,
        to: kid.id,
        points: [
          { x: box.x + box.w, y: box.y + 45 },
          { x: (box.x + box.w + kid.x) / 2, y: box.y + 45 },
          { x: (box.x + box.w + kid.x) / 2, y: kid.y + 45 },
          { x: kid.x, y: kid.y + 45 },
        ],
      });
    }
    return box;
  };
  place(root, 0);
  return { title, alt, boxes, connectors };
}
