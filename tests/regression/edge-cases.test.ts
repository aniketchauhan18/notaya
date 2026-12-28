// Real-world edge cases drawn from actual Notaya documents and failures:
// cache hit/miss lanes, feedback loops, fan-out, long labels, containers,
// title/footer clearance, shared lanes, diagonal routing, duplicate ids.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  assertFontExists,
  audit,
  centerSpec,
  fitLabel,
  pixelAudit,
  renderSvg,
  textOverflows,
  validateSpec,
  type DiagramSpec,
} from "../../scripts/diagrams/diagrams.js";

const box = (id: string, x: number, y: number, label = id) => ({
  id,
  x,
  y,
  w: 220,
  h: 100,
  fill: "#a5d8ff",
  label,
});

test("bundled cache example is clean end to end", () => {
  const spec = validateSpec(
    JSON.parse(readFileSync("examples/diagrams/architecture/cache.spec.json", "utf8")),
  );
  assert.deepEqual([...audit(spec), ...pixelAudit(spec), ...textOverflows(spec)], []);
  assert.ok(renderSvg(spec).includes("<svg"));
});

test("feedback loop routed outside passes; through boxes fails", () => {
  const boxes = [box("client", 100, 350), box("api", 500, 350), box("db", 900, 350)];
  const good: DiagramSpec = {
    title: "Loop",
    boxes,
    connectors: [
      {
        from: "client",
        to: "api",
        points: [
          { x: 320, y: 400 },
          { x: 500, y: 400 },
        ],
      },
      {
        from: "db",
        to: "client",
        points: [
          { x: 1010, y: 450 },
          { x: 1010, y: 650 },
          { x: 210, y: 650 },
          { x: 210, y: 450 },
        ],
      },
    ],
  };
  assert.deepEqual(audit(good), []);
  const bad = structuredClone(good);
  bad.connectors[1].points = [
    { x: 900, y: 400 },
    { x: 320, y: 400 },
  ];
  assert.ok(audit(bad).length > 0);
});

test("two connectors sharing one lane are rejected", () => {
  const spec: DiagramSpec = {
    title: "Lanes",
    boxes: [box("a", 100, 300), box("b", 700, 300), box("c", 100, 550), box("d", 700, 550)],
    connectors: [
      {
        from: "a",
        to: "b",
        points: [
          { x: 320, y: 350 },
          { x: 700, y: 350 },
        ],
      },
      {
        from: "c",
        to: "d",
        points: [
          { x: 320, y: 600 },
          { x: 450, y: 600 },
          { x: 450, y: 350 },
          { x: 700, y: 350 },
        ],
      },
    ],
  };
  assert.ok(pixelAudit(spec).some((e) => e.includes("share")));
});

test("diagonal and zero-length segments are rejected", () => {
  const spec: DiagramSpec = {
    title: "Diag",
    boxes: [box("a", 100, 300), box("b", 700, 500)],
    connectors: [
      {
        from: "a",
        to: "b",
        points: [
          { x: 320, y: 350 },
          { x: 700, y: 550 },
        ],
      },
    ],
  };
  assert.ok(pixelAudit(spec).some((e) => e.includes("diagonal")));
});

test("box in title band or footer band is rejected", () => {
  const spec: DiagramSpec = { title: "Bands", boxes: [box("a", 100, 40)], connectors: [] };
  assert.ok(pixelAudit(spec).length > 0);
});

test("overlapping boxes are rejected", () => {
  const spec: DiagramSpec = {
    title: "Overlap",
    boxes: [box("a", 100, 300), box("b", 200, 320)],
    connectors: [],
  };
  assert.ok(audit(spec).length > 0);
});

test("very long label shrinks and wraps instead of overflowing", () => {
  const { lines, fontSize } = fitLabel("Distributed consensus coordinator service", 220, 100);
  assert.ok(fontSize <= 42 && lines.length >= 2);
});

test("multi-line label keeps explicit line breaks", () => {
  const { lines } = fitLabel("Cache\nRedis cluster", 260, 110);
  assert.ok(lines.length >= 2);
});

test("duplicate ids and ghost endpoints fail validation", () => {
  assert.throws(() =>
    validateSpec({ title: "x", boxes: [box("a", 0, 0), box("a", 300, 0)], connectors: [] }),
  );
  assert.throws(() =>
    validateSpec({
      title: "x",
      boxes: [box("a", 0, 0)],
      connectors: [
        {
          from: "a",
          to: "ghost",
          points: [
            { x: 0, y: 0 },
            { x: 1, y: 1 },
          ],
        },
      ],
    }),
  );
});

test("left-hugging content gets centred on the canvas", () => {
  const spec: DiagramSpec = {
    title: "C",
    boxes: [box("a", 40, 350), box("b", 320, 350)],
    connectors: [],
  };
  const centered = centerSpec(spec);
  const left = Math.min(...centered.boxes.map((b) => b.x));
  const right = Math.max(...centered.boxes.map((b) => b.x + b.w));
  assert.ok(Math.abs(left - (1600 - right)) <= 2);
});

test("diamond decision shape renders", () => {
  const spec: DiagramSpec = {
    title: "Decision",
    boxes: [{ ...box("d", 600, 350, "Hit?"), shape: "diamond" }],
    connectors: [],
  };
  assert.ok(renderSvg(spec).includes("<svg"));
});

test("empty connectors and single box are valid", () => {
  const spec = validateSpec({ title: "One", boxes: [box("a", 600, 350)], connectors: [] });
  assert.deepEqual(audit(spec), []);
});

import { cycleSpec, treeSpec } from "../../scripts/diagrams/layouts.js";

test("cycle layout generates a closed ring of connectors", () => {
  const spec = cycleSpec("Krebs cycle", [
    "Citrate",
    "Isocitrate",
    "Alpha-KG",
    "Succinate",
    "Malate",
    "Oxaloacetate",
  ]);
  assert.equal(spec.boxes.length, 6);
  assert.equal(spec.connectors.length, 6);
  assert.ok(renderSvg(spec).includes("<svg"));
});

test("tree layout routes parent to children with elbows", () => {
  const spec = treeSpec("Life", "Life", {
    Life: ["Plants", "Animals"],
    Plants: ["Moss", "Fern"],
    Animals: ["Fish", "Bird"],
  });
  assert.equal(spec.boxes.length, 7);
  assert.deepEqual(
    pixelAudit(spec).filter((e) => e.includes("diagonal")),
    [],
  );
});

test("missing Caveat font fails loudly instead of blank labels", () => {
  assert.throws(() => assertFontExists("/nonexistent/Caveat.ttf"), /fetch-font\.ts/);
});

import { toExcalidraw } from "../../scripts/diagrams/exports/export-excalidraw.js";
import { toMermaid } from "../../scripts/diagrams/exports/export-mermaid.js";

test("excalidraw export keeps every box, arrow, and label", () => {
  const spec = JSON.parse(readFileSync("examples/diagrams/architecture/cache.spec.json", "utf8"));
  const doc = toExcalidraw(spec) as { elements: Array<Record<string, unknown>> };
  const arrows = doc.elements.filter((e) => e.type === "arrow");
  assert.equal(arrows.length, spec.connectors.length);
  for (const e of doc.elements) {
    for (const k of ["id", "type", "x", "y", "width", "height"]) assert.ok(k in e, k);
  }
  const texts = doc.elements.filter((e) => e.type === "text").map((e) => e.text);
  assert.ok(texts.some((t) => String(t).includes("Redis")));
});

test("mermaid export names every node and edge", () => {
  const spec = JSON.parse(readFileSync("examples/diagrams/architecture/cache.spec.json", "utf8"));
  const mmd = toMermaid(spec);
  assert.ok(mmd.startsWith("flowchart LR"));
  for (const b of spec.boxes) assert.ok(mmd.includes(b.id), b.id);
  assert.equal((mmd.match(/-->/g) ?? []).length, spec.connectors.length);
});

import { sequenceSpec } from "../../scripts/diagrams/layouts.js";
test("sequence layout: lifelines, returns dashed, self-call loops", () => {
  const spec = sequenceSpec(
    "Login",
    ["User", "App", "DB"],
    [
      { from: "User", to: "App", label: "login" },
      { from: "App", to: "App", label: "validate" },
      { from: "App", to: "DB", label: "query" },
      { from: "DB", to: "App", label: "row", kind: "return" },
    ],
  );
  assert.deepEqual(audit(spec), []);
  assert.equal(spec.connectors.filter((c) => c.noArrow).length, 3);
  assert.ok(spec.connectors.some((c) => c.dashed && c.label === "row"));
});

import { erSpec } from "../../scripts/diagrams/layouts.js";
test("ER layout: attributes inside entities, cardinality labels", () => {
  const spec = erSpec(
    "Shop",
    [
      { name: "users", attributes: ["id PK", "email"] },
      { name: "orders", attributes: ["id PK", "user_id FK"] },
      { name: "products", attributes: ["id PK", "price"] },
    ],
    [
      { from: "users", to: "orders", label: "1 : N" },
      { from: "orders", to: "products", label: "M : N" },
    ],
  );
  assert.deepEqual(audit(spec), []);
  assert.ok(spec.boxes[0].label.includes("email"));
});

import { swimlaneSpec } from "../../scripts/diagrams/layouts.js";
test("swimlane layout: steps stay in lanes, cross-lane flow routes", () => {
  const spec = swimlaneSpec(
    "Order",
    ["Customer", "Store", "Courier"],
    [
      { lane: "Customer", label: "place order" },
      { lane: "Store", label: "pack" },
      { lane: "Courier", label: "deliver" },
      { lane: "Customer", label: "receive" },
    ],
  );
  assert.deepEqual(audit(spec), []);
  assert.equal(spec.containers?.length, 3);
});

import { fitHeight } from "../../scripts/diagrams/diagrams.js";
test("canvas height fits content, no excessive white gap", () => {
  const spec = erSpec("Shop", [{ name: "users", attributes: ["id"] }], []);
  assert.ok(fitHeight(spec) < 620);
});

test("cycle scales to 12 nodes without overlap; tree chain has no zero segments", () => {
  const c = cycleSpec(
    "C",
    Array.from({ length: 12 }, (_, i) => "n" + i),
  );
  assert.deepEqual(audit(c), []);
  const t = treeSpec("T", "root", { root: ["a"], a: ["b"], b: ["c"] });
  assert.deepEqual(pixelAudit(t), []);
});

test("edge label placement avoids boxes or audit reports collision", async () => {
  const { edgeLabelPos } = await import("../../scripts/diagrams/diagrams.js");
  const spec = {
    title: "T",
    boxes: [{ id: "a", x: 100, y: 200, w: 200, h: 100, label: "A", fill: "#fff" }],
    connectors: [
      {
        from: "a",
        to: "a",
        label: "HTTPS",
        points: [
          { x: 300, y: 250 },
          { x: 600, y: 250 },
        ],
      },
    ],
  } as never;
  const pos = edgeLabelPos(
    (spec as { connectors: never[] }).connectors[0],
    (spec as { boxes: never[] }).boxes,
  );
  assert.equal(pos.collides, false);
});
