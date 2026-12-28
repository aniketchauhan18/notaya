import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parse, stringify } from "yaml";
import { layout, semantic } from "../../scripts/diagrams/semantic.js";
import { audit, pixelAudit, textOverflows } from "../../scripts/diagrams/diagrams.js";
import { toExcalidraw } from "../../scripts/diagrams/exports/export-excalidraw.js";
import { toMermaid } from "../../scripts/diagrams/exports/export-mermaid.js";

test(
  "automatic routes preserve endpoints, labels and clearances",
  { skip: !existsSync("assets/fonts/Caveat.ttf") },
  async () => {
    const g = parse(readFileSync("examples/diagrams/loan.yaml", "utf8"));
    for (const direction of ["horizontal", "vertical"]) {
      const s = await layout({ ...g, direction });
      assert.equal(s.direction, direction);
      assert.deepEqual([...audit(s), ...pixelAudit(s), ...textOverflows(s)], []);
      assert.deepEqual(
        s.connectors.map(({ from, to, label }) => ({ from, to, label })),
        g.edges,
      );
    }
    g.edges[0].to = "missing";
    await assert.rejects(layout(g), /endpoints/);
  },
);

test(
  "splits flows over 12 nodes, preserves duplicate edges, and rejects disconnected trees and isolated nodes",
  { skip: !existsSync("assets/fonts/Caveat.ttf") },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "semantic-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));

    const nodes = Array.from({ length: 13 }, (_, i) => ({
      id: "n" + (i + 1),
      label: "Step " + (i + 1),
    }));
    const edges = [
      ...Array.from({ length: 12 }, (_, i) => ({
        from: "n" + (i + 1),
        to: "n" + (i + 2),
        label: "e" + (i + 1),
      })),
      { from: "n1", to: "n2", label: "dup" },
    ];
    const flowYaml = join(dir, "flow.yaml");
    writeFileSync(
      flowYaml,
      stringify({ title: "Large flow", alt: "Thirteen connected steps", nodes, edges }),
    );
    const outFlow = join(dir, "out-flow");
    await semantic(flowYaml, outFlow);
    const specs = readdirSync(outFlow)
      .filter((f) => f.endsWith(".spec.json"))
      .sort()
      .map((f) => JSON.parse(readFileSync(join(outFlow, f), "utf8")));
    assert.ok(specs.length > 1, "Expected large flow to split into multiple panels");
    const actualEdges = specs.flatMap((s) =>
      s.connectors.map((c: { from: string; to: string; label?: string }) => ({
        from: c.from,
        to: c.to,
        label: c.label,
      })),
    );
    assert.deepEqual(actualEdges, edges);

    const isolatedYaml = join(dir, "isolated.yaml");
    writeFileSync(
      isolatedYaml,
      stringify({
        title: "Isolated",
        alt: "Has isolated node",
        nodes: [...nodes, { id: "orphan", label: "Orphan" }],
        edges,
      }),
    );
    await assert.rejects(semantic(isolatedYaml, join(dir, "out-isolated")), /isolated/i);

    const treeYaml = join(dir, "tree.yaml");
    writeFileSync(
      treeYaml,
      stringify({
        type: "tree",
        title: "Disconnected",
        alt: "Disconnected tree",
        root: "a",
        children: { a: ["b"], c: ["d"] },
      }),
    );
    await assert.rejects(semantic(treeYaml, join(dir, "out-tree")), /Disconnected tree/);
  },
);

test(
  "excalidraw bindings and mermaid arrows preserve direction and detect reversed edges",
  { skip: !existsSync("assets/fonts/Caveat.ttf") },
  async () => {
    const g = {
      title: "Direction check",
      alt: "A to B to C",
      type: "flowchart" as const,
      direction: "horizontal" as const,
      nodes: [
        { id: "a", label: "Alpha" },
        { id: "b", label: "Beta" },
        { id: "c", label: "Gamma" },
      ],
      edges: [
        { from: "a", to: "b", label: "first" },
        { from: "b", to: "c", label: "second" },
      ],
    };
    const spec = await layout(g);
    const ex = toExcalidraw(spec) as {
      elements: Array<{
        id: string;
        type: string;
        text?: string;
        startBinding?: { elementId: string };
        endBinding?: { elementId: string };
      }>;
    };
    const labelById = new Map<string, string>();
    for (const el of ex.elements) {
      if (el.type === "text" && el.text) {
        const container = ex.elements.find(
          (b) => b.type !== "text" && b.id === (el as { containerId?: string }).containerId,
        );
        if (container) labelById.set(container.id, el.text);
      }
    }
    const exEdges = ex.elements
      .filter((el) => el.type === "arrow")
      .map((el) => ({
        from: labelById.get(el.startBinding?.elementId ?? ""),
        to: labelById.get(el.endBinding?.elementId ?? ""),
      }));
    assert.deepEqual(exEdges, [
      { from: "Alpha", to: "Beta" },
      { from: "Beta", to: "Gamma" },
    ]);

    const mmd = toMermaid(spec);
    assert.match(mmd, /a -->\|first\| b/);
    assert.match(mmd, /b -->\|second\| c/);

    // Reversed edge preserves arrow count (2) but fails directional check.
    const reversedSpec = {
      ...spec,
      connectors: [{ ...spec.connectors[0], from: "b", to: "a" }, spec.connectors[1]],
    };
    const revMmd = toMermaid(reversedSpec);
    assert.equal((revMmd.match(/-->/g) ?? []).length, 2);
    assert.doesNotMatch(revMmd, /a -->\|first\| b/);
  },
);
