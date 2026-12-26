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

## Uniqueness rule
Never one template for everything. Pick the type that matches the
subject: sequence for interactions over time, ER for data, swimlane
for who does what, cycle for loops, tree for hierarchy, architecture
containers for systems, process path for journeys. Vary layout
direction, grouping, and emphasis per diagram; two diagrams in one
document must not look like the same grid with different labels.
Canvas height auto-fits content (fitHeight): no excessive white
gap at top or bottom.
