// Regression tests: audit catches bad routing, fitting never overflows,
// centering is idempotent. Run with `npm test` (node:test via tsx).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  audit,
  centerSpec,
  fitLabel,
  pixelAudit,
  type DiagramSpec,
} from "../../scripts/diagrams/diagrams.js";

const base: DiagramSpec = {
  title: "T",
  boxes: [
    { id: "a", x: 100, y: 300, w: 200, h: 100, fill: "#a5d8ff", label: "A" },
    { id: "b", x: 600, y: 300, w: 200, h: 100, fill: "#b2f2bb", label: "B" },
  ],
  connectors: [
    {
      from: "a",
      to: "b",
      points: [
        { x: 300, y: 350 },
        { x: 600, y: 350 },
      ],
    },
  ],
};

test("clean spec passes both audits", () => {
  assert.deepEqual([...audit(base), ...pixelAudit(base)], []);
});

test("line through a box is rejected", () => {
  const bad = structuredClone(base);
  bad.connectors[0].points = [
    { x: 300, y: 350 },
    { x: 700, y: 350 },
    { x: 700, y: 600 },
  ];
  assert.ok(audit(bad).length > 0);
});

test("fitLabel shrinks long labels", () => {
  const { fontSize } = fitLabel("A very long label that must shrink", 200, 100);
  assert.ok(fontSize < 42);
});

test("centerSpec is idempotent", () => {
  assert.deepEqual(centerSpec(centerSpec(base)), centerSpec(base));
});

test("crossed arrows fail in both orders while a junction stays valid", () => {
  const spec = structuredClone(base);
  const points = [
    { x: 450, y: 420 },
    { x: 450, y: 280 },
  ];
  spec.connectors.push({ from: "b", to: "a", points });
  for (let i = 0; i < 2; i++) {
    assert.match(pixelAudit(spec).join(" "), /cross at \(450, 350\)/);
    spec.connectors.reverse();
  }
  points[1].y = 350;
  assert.deepEqual(pixelAudit(spec), []);
});
