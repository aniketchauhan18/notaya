# Notaya

**Excalidraw-style diagrams and LaTeX notes PDFs, as a skill for AI agents.**

Notaya teaches an AI agent (Claude Code, Cursor, Codex, and other
agentskills-compatible agents) to produce polished study-notes PDFs:
hand-drawn architecture diagrams with machine-checked routing, typeset in
LaTeX with a proper modular type scale.

The name blends *notes* with *aya*.

## Install

```bash
npx skills add aniketchauhan18/notaya -g
```

Then ask your agent for "study notes PDF with diagrams" and Notaya triggers.

## What it does

- **Diagrams**: spec JSON to Excalidraw-style SVG/PNG (roughjs + resvg).
  Layer containers, semantic arrows, text that never overflows its block.
- **Pixel-perfect audit**: no line crosses a component, no shared lanes,
  no title/footer collisions. A 50-iteration feedback loop proves it.
- **Typography**: minor-third type scale, distinct heading hierarchy,
  full-width abstract, non-bold contents, letterspaced running header,
  centred figures, and no em dashes.
- **Verification**: compile twice, check warnings, render pages, look at them.

## Quick start (without an agent)

```bash
npm install
npx tsx scripts/doctor.ts                      # probe Node / TeX / Poppler
npx tsx scripts/audit-lines.ts examples/cache.spec.json
npx tsx scripts/diagrams.ts examples/cache.spec.json
npx tsx scripts/build-pdf.ts your-notes.tex     # needs pdflatex or tectonic
```

Requirements: Node.js 20+. For PDF compilation, pdflatex (TinyTeX) or
tectonic; pdftoppm (Poppler) for visual QA. Without TeX, Notaya still
delivers the `.tex` source and diagram files.

## Layout

| Path | Purpose |
|---|---|
| `SKILL.md` | Agent instructions and triggers |
| `scripts/` | TypeScript pipeline: diagrams, audit, feedback loop, doctor, build |
| `references/` | Diagram rules, spec format, typography, troubleshooting |
| `assets/` | LaTeX notes template |
| `examples/` | Sample diagram spec |
| `evals/` | Trigger queries for testing |

## Example gallery

- `examples/cache.spec.json`: cache hit/miss flow, audited and verified.
- Cycle layout: `cycleSpec` in `scripts/layouts.ts` for ring diagrams.
- Tree layout: `treeSpec` in `scripts/layouts.ts` for taxonomy maps.

Every gallery example must pass `scripts/verify.ts`.

## Contributing

Open to all collaborations. See [CONTRIBUTING.md](CONTRIBUTING.md).
Good first contributions: new diagram examples, typography rules with
sources, and fixes for edge cases you hit in real documents.

## Inspiration and credits

Notaya stands on open-source shoulders. Thank you to:

- [Excalidraw](https://excalidraw.com) for the hand-drawn diagram language
  this skill imitates, and [roughjs](https://roughjs.com) for drawing it.
- [thomasguillot/typography-skills](https://github.com/thomasguillot/typography-skills)
  (MIT) for the print typography rules behind our type scale, margin
  hierarchy, and proximity rules, themselves drawn from the
  [Typography Handbook](https://typographyhandbook.com).
- Robert Bringhurst, *The Elements of Typographic Style*, and Matthew
  Butterick, *Practical Typography*, for measure, leading, and indentation.
- [resvg](https://github.com/RazrFalcon/resvg) for fast SVG to PNG rendering.
- The [Agent Skills](https://agentskills.io) format and the
  [skills CLI](https://github.com/vercel-labs/skills) for making skills
  installable with one command.
- LaTeX, TinyTeX, and Poppler for typesetting and visual QA.

If Notaya helps you, consider starring or contributing to these projects too.

## License

MIT. See [LICENSE](LICENSE).
