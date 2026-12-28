import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSpec, type DiagramSpec } from "../../scripts/diagrams/diagrams.js";
import { sequenceSpec } from "../../scripts/diagrams/layouts.js";
import { toExcalidraw } from "../../scripts/diagrams/exports/export-excalidraw.js";
import { toMermaid } from "../../scripts/diagrams/exports/export-mermaid.js";
const spec: DiagramSpec = {
  title: "IDs",
  footer: "Footer",
  boxes: ["title", "title-text", "arrow-0", "footer", "end"].map((id, i) => ({
    id,
    x: i * 250 - 10,
    y: 200,
    w: 160,
    h: 90,
    fill: "#ffffff",
    label: id,
  })),
  connectors: [
    {
      from: "title",
      to: "title-text",
      points: [
        { x: 150, y: 245 },
        { x: 240, y: 245 },
      ],
      dashed: true,
      noArrow: true,
      label: 'a|"b"',
    },
  ],
};
test("raw spec reports the path before rendering", () => {
  assert.deepEqual(validateSpec(spec), spec);
  for (const [field, value] of Object.entries({
    label: undefined,
    x: Infinity,
    h: 0,
    shape: "typo",
    fill: "invalid!",
  })) {
    assert.throws(
      () => validateSpec({ ...spec, boxes: [{ ...spec.boxes[0], [field]: value }] }),
      new RegExp("boxes[.]0[.]" + field),
    );
  }
});
test("generated element IDs cannot collide with nodes or bindings", () => {
  const doc = JSON.parse(JSON.stringify(toExcalidraw(spec)));
  const ids = new Set(doc.elements.map((e: { id: string }) => e.id));
  assert.equal(ids.size, doc.elements.length);
  assert.deepEqual(toExcalidraw(spec), doc);
  for (const e of doc.elements) {
    if (e.containerId) assert.ok(ids.has(e.containerId));
    for (const ref of e.boundElements) assert.ok(ids.has(ref.id));
    if (e.type === "arrow") {
      assert.equal(e.startBinding.elementId, "title");
      assert.equal(e.endBinding.elementId, "title-text");
      assert.equal(e.endArrowhead, null);
      assert.equal(e.strokeStyle, "dashed");
    }
  }
});
test("direction, label escaping, dashed connections and lifelines", () => {
  const vertical = { ...spec, direction: "vertical" as const };
  const text = toMermaid(vertical);
  assert.match(text, /^flowchart TD/);
  assert.match(text, /title -[.]-.*#124;.*#34;.*title-text/);
  assert.doesNotMatch(text, /^  end\[/m);
  const seq = sequenceSpec(
    "Call",
    ["A", "B"],
    [{ from: "B", to: "A", kind: "return", label: "done" }],
  );
  assert.match(toMermaid(seq), /B -[.]->\|done\| A/);
  assert.doesNotMatch(toMermaid(seq), /A .* A\n/);
});

test("vertical connector labels sit beside their line", () => {
  const vertical: DiagramSpec = {
    title: "Vertical",
    width: 900,
    boxes: spec.boxes.slice(0, 2).map((b, i) => ({ ...b, x: 370, y: 150 + i * 300 })),
    connectors: [
      {
        from: "title",
        to: "title-text",
        label: "Available",
        points: [
          { x: 450, y: 240 },
          { x: 450, y: 450 },
        ],
      },
    ],
  };
  const doc = JSON.parse(JSON.stringify(toExcalidraw(vertical)));
  const label = doc.elements.find((e: { id: string }) => e.id === "arrow-0-label");
  assert.ok(label.x > 450 || label.x + label.width < 450);
});
