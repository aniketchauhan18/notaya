# Diagram types

Generators in scripts/layouts.ts, all emitting audited specs:
- cycleSpec: rings (Krebs, life cycles)
- treeSpec: taxonomy, argument maps
- sequenceSpec: actors, dashed lifelines, sync/async/return messages,
  self-calls loop right. Example: examples/login-sequence.png
- erSpec: entities with attribute rows, cardinality labels (1 : N,
  M : N). Keep relation labels short so they fit between entities.
  Example: examples/shop-er.png
- swimlaneSpec: lane containers, steps in lanes, cross-lane flows.
  Example: examples/order-swimlane.png
Plus hand-written specs for architecture/flowchart/process diagrams.
Not yet: charts with axes, anatomical drawings.
