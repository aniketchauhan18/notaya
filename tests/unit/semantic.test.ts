import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { parse } from "yaml";
import { layout } from "../../scripts/diagrams/semantic.js";
import { audit, pixelAudit, textOverflows } from "../../scripts/diagrams/diagrams.js";
test(
  "automatic routes preserve endpoints, labels and clearances",
  { skip: !existsSync("assets/fonts/Caveat.ttf") },
  async () => {
    const g = parse(readFileSync("examples/diagrams/loan.yaml", "utf8"));
    for (const direction of ["horizontal", "vertical"]) {
      const s = await layout({ ...g, direction });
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
