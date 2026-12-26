# Editable exports: Excalidraw and Mermaid

Every Notaya diagram starts as an audited spec JSON. From that one
source, three renderers:

- PNG (`scripts/diagrams/diagrams.ts`): for the LaTeX PDF.
- `.excalidraw` (`scripts/diagrams/exports/export-excalidraw.ts`): open at excalidraw.com
  or in the VS Code Excalidraw extension and edit freely. Arrows carry
  start/end bindings, text is bound to its box, containers export as
  dashed frames. Routes come from the audited spec, so the editable
  file starts with no line crossing any component.
- Mermaid (`scripts/diagrams/exports/export-mermaid.ts`): flowchart DSL for GitHub and
  docs. Geometry is dropped; Mermaid lays out its own.

## Depth first (borrowed from coleam00/excalidraw-diagram-skill)
Assess depth before drawing: simple/conceptual diagrams get one flow;
comprehensive/technical diagrams get multi-zoom structure: summary flow
first, section boundaries (containers) second, detail inside sections
third. Research the system before drawing it; a wrong arrow is worse
than a missing box.

## Templates (borrowed from github/awesome-copilot)
Start from the closest shape instead of a blank canvas: flowchart,
sequence lanes, ER, mindmap tree, cycle, swimlane. `scripts/diagrams/layouts.ts`
generates cycle and tree specs; `examples/diagrams/architecture/cache.spec.json` is the
architecture starter. Eraser's five types (flowchart, ERD, cloud
architecture, sequence, BPMN) are the checklist for coverage.

## Icons
Notaya does not bundle icon libraries. In Excalidraw, add your own
`.excalidrawlib` (AWS/GCP/Azure packs exist) to the exported file.
