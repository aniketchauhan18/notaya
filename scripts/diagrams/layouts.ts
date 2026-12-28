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
    cy = Math.max(540, Math.max(300, labels.length * 52) + 230),
    r = Math.max(300, labels.length * 52);
  const boxes: Box[] = labels.map((label, i) => {
    const a = (i / labels.length) * Math.PI * 2 - Math.PI / 2;
    return {
      id: `n${i}`,
      x: Math.round(
        cx +
          r * Math.cos(a) -
          Math.max(labels.length > 8 ? 150 : 190, Math.min(260, label.length * 17 + 40)) / 2,
      ),
      y: Math.round(cy + r * Math.sin(a) - 42),
      w: Math.max(labels.length > 8 ? 150 : 190, Math.min(260, label.length * 17 + 40)),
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
      ring: true,
      points: edgePoints(b, next),
    };
  });
  return { title, alt, boxes, connectors, height: Math.round(cy + r + 190) };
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
    kidBoxes.forEach((kid, ki) => {
      connectors.push({
        from: label,
        to: kid.id,
        points:
          box.y === kid.y
            ? [
                { x: box.x + box.w, y: box.y + 45 },
                { x: kid.x, y: kid.y + 45 },
              ]
            : [
                { x: box.x + box.w, y: box.y + 30 + ki * 14 },
                { x: (box.x + box.w + kid.x) / 2 + ki * 12, y: box.y + 30 + ki * 14 },
                { x: (box.x + box.w + kid.x) / 2 + ki * 12, y: kid.y + 45 },
                { x: kid.x, y: kid.y + 45 },
              ],
      });
    });
    return box;
  };
  place(root, 0);
  return { title, alt, boxes, connectors };
}

// Sequence layout: actors on top, dashed lifelines, messages in time
// order. Returns are dashed; self-calls loop right and back.
export interface SeqMessage {
  from: string;
  to: string;
  label: string;
  kind?: "sync" | "async" | "return";
}
export function sequenceSpec(
  title: string,
  actors: string[],
  messages: SeqMessage[],
  alt?: string,
): DiagramSpec {
  const gap = 1400 / Math.max(actors.length, 1);
  const cx = (i: number) => Math.round(100 + gap * i + gap / 2);
  const boxes: Box[] = actors.map((label, i) => ({
    id: label,
    x: cx(i) - 110,
    y: 150,
    w: 220,
    h: 84,
    fill: FILLS[i % FILLS.length],
    label,
  }));
  const idx = new Map(actors.map((a, i) => [a, i]));
  const bottom = 320 + messages.length * 86;
  const connectors: Connector[] = actors.map((a, i) => ({
    from: a,
    to: a,
    dashed: true,
    noArrow: true,
    color: "#868e96",
    points: [
      { x: cx(i), y: 234 },
      { x: cx(i), y: bottom },
    ],
  }));
  messages.forEach((m, i) => {
    const y = 320 + i * 86;
    const a = cx(idx.get(m.from) ?? 0);
    const b = cx(idx.get(m.to) ?? 0);
    const points =
      m.from === m.to
        ? [
            { x: a, y },
            { x: a + 90, y },
            { x: a + 90, y: y + 44 },
            { x: a, y: y + 44 },
          ]
        : [
            { x: a, y },
            { x: b, y },
          ];
    connectors.push({
      from: m.from,
      to: m.to,
      label: m.label,
      dashed: m.kind === "return",
      points,
    });
  });
  return { title, alt, boxes, connectors, height: Math.max(920, bottom + 120) };
}

// ER layout: entities with attribute rows, cardinality on relations.
export interface ErEntity {
  name: string;
  attributes: string[];
}
export interface ErRelation {
  from: string;
  to: string;
  label: string;
}
export function erSpec(
  title: string,
  entities: ErEntity[],
  relations: ErRelation[],
  alt?: string,
): DiagramSpec {
  const gap = 1400 / Math.max(entities.length, 1);
  const boxes: Box[] = entities.map((e, i) => ({
    id: e.name,
    x: Math.round(100 + gap * i + gap / 2 - 150),
    y: 280,
    w: 300,
    h: 84 + e.attributes.length * 52,
    fill: FILLS[i % FILLS.length],
    label: [e.name, ...e.attributes].join("\n"),
  }));
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const connectors: Connector[] = relations.map((r, i) => {
    const a = byId.get(r.from)!;
    const b = byId.get(r.to)!;
    const y = 200 - i * 46;
    const ax = a.x + a.w / 2;
    const bx = b.x + b.w / 2;
    return {
      from: r.from,
      to: r.to,
      label: r.label,
      points:
        Math.abs(bx - ax) > gap * 1.5
          ? [
              { x: ax, y: a.y },
              { x: ax, y: y + 40 },
              { x: bx, y: y + 40 },
              { x: bx, y: b.y },
            ]
          : [
              { x: a.x + a.w, y: a.y + 90 },
              { x: b.x, y: b.y + 90 },
            ],
    };
  });
  return { title, alt, boxes, connectors };
}

// Swimlane layout: lane containers, steps stacked in their lane,
// flows elbow-routed between steps in time order.
export interface SwimStep {
  lane: string;
  label: string;
}
export function swimlaneSpec(
  title: string,
  lanes: string[],
  steps: SwimStep[],
  alt?: string,
): DiagramSpec {
  const laneW = 1400 / Math.max(lanes.length, 1);
  const containers = lanes.map((label, i) => ({
    x: Math.round(100 + laneW * i),
    y: 150,
    w: Math.round(laneW - 24),
    h: 640,
    label,
    fill: ["#f3f0ff", "#e7f5ff", "#ebfbee", "#fff9db"][i % 4],
    border: ["#7048e8", "#1971c2", "#2b8a3e", "#e67700"][i % 4],
  }));
  const perLane = new Map<string, number>();
  const boxes: Box[] = steps.map((s, i) => {
    const lane = lanes.indexOf(s.lane);
    const row = perLane.get(s.lane) ?? 0;
    perLane.set(s.lane, row + 1);
    return {
      id: `s${i}`,
      x: Math.round(100 + laneW * lane + 24),
      y: 250 + row * 150,
      w: Math.round(laneW - 72),
      h: 96,
      fill: FILLS[i % FILLS.length],
      label: s.label,
    };
  });
  const connectors: Connector[] = boxes.slice(1).map((b, i) => {
    const a = boxes[i];
    const ax = a.x + a.w / 2;
    const bx = b.x + b.w / 2;
    const points =
      ax === bx
        ? [
            { x: ax, y: a.y + a.h },
            { x: bx, y: b.y },
          ]
        : b.y > a.y
          ? [
              { x: ax, y: a.y + a.h },
              { x: ax, y: (a.y + a.h + b.y) / 2 },
              { x: bx, y: (a.y + a.h + b.y) / 2 },
              { x: bx, y: b.y },
            ]
          : [
              { x: bx > ax ? a.x + a.w : a.x, y: a.y + a.h / 2 },
              { x: bx > ax ? b.x : b.x + b.w, y: b.y + b.h / 2 },
            ];
    return { from: a.id, to: b.id, points };
  });
  return { title, alt, boxes, connectors, containers };
}
