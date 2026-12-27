# Notaya

[![CI](https://github.com/aniketchauhan18/notaya/actions/workflows/ci.yml/badge.svg)](https://github.com/aniketchauhan18/notaya/actions/workflows/ci.yml)

**Research a topic from first principles and turn it into a printable learning guide.**

Notaya teaches an AI agent (Claude Code, Cursor, Codex, and other
agentskills-compatible agents) to produce polished study-notes PDFs:
hand-drawn architecture diagrams with machine-checked routing, typeset in
LaTeX with a shared print style.

The name blends *notes* with *aya*.

## Learn a subject from scratch

Invoke Notaya with a topic such as “Caching”. The agent plans for a beginner, reads sources, connects claims to passages, teaches prerequisites and gives practice with worked answers. For source-only revision, specify the material and page limit. For web research the agent needs browsing access.

For a new guide, see the [authoring workflow](references/authoring.md). The [tiles example](examples/learning/tiles/guide.yaml) generates a v3 record, linked citations and separate solutions from one YAML manuscript. The commands below run from the repository root.

```bash
npm run setup
npm run notaya -- generate examples/learning/tiles build/tiles
npm run notaya -- diagrams examples/diagrams/loan.yaml build/loan
```

Setup runs npm ci and checks the complete PDF toolchain. On x64 Linux with APT it can extract Poppler locally. Install missing TeX packages using the doctor instructions. For an isolated environment run `docker build -t notaya .` and `docker run --rm notaya`. The default container command runs the tests.

### Existing TeX projects

The agent writes the guide. The TypeScript commands below build and check an existing guide directory. Use the [cache lesson](examples/learning/cache/main.tex) or [history lesson](examples/learning/history/main.tex) as a starting point. See the [study record format](references/research/study-record.md).

```bash
npm ci
npm run doctor
npx tsx scripts/environment/fetch-font.ts
npm run verify:study -- examples/learning/cache/study.json
npm run build:example -- examples/learning/cache build/cache
npm run verify:guide -- build/cache/study.json build/cache/main.pdf
```

Use a fresh output directory for each build. Replace each occurrence of the guide name in the commands with `history` for the no-figure example. The output contains the PDF, TeX, JSON record, auxiliary files and declared exports. Verification writes extracted text, page previews and `verification.json`. A build manifest detects changed files. Share the PDF and editable sources, keeping diagnostic files private where appropriate.

The v2 study check connects every goal to a research question, records search decisions, distinguishes supporting and contrary evidence, and checks derivations and practice coverage. See the [research workflow](references/research/research.md). The guide check compares the compiled labels, citations, figures and exports and runs Poppler. A provisional guide cannot pass final verification. Review the actual sources and inspect every page before delivery. Automated checks cannot judge teaching quality. See the [review instructions](references/authoring.md#review-and-delivery).

For release comparisons run `npm run evaluate -- path/to/results.json` with a caller-provided results file. Keep evaluation records outside the repository.

## Typography and print checks

Use the [notes template](assets/latex/notes-template.tex) with [notaya.sty](assets/latex/notaya.sty). Both pilots use this style. Guide builds include the style file in the output. Keep it beside the TeX source when editing elsewhere. The standalone build command can also find the bundled style.

The [typography guide](references/typography/typography.md) covers cover titles, running headers, lesson headings, exercises, captions and references. Full verification uses Poppler including pdffonts. The typography report shows estimated line length, minimum text clearance and embedded fonts. Review any warnings alongside the rendered previews.

Open the contact sheet listed under `layout.index` in `verification.json`. See [visual review](references/typography/typography.md#visual-review) for comparing builds, interpreting measurement crops and recording approval for an exact PDF.

## Install

```bash
npx skills add aniketchauhan18/notaya -g
```

Then ask your agent for "study notes PDF with diagrams" and Notaya triggers.

### Portable installation

From a source checkout run `npm ci` and `npm run package:skill` (maintainers need `zip` and `unzip` to build and test `dist/notaya.zip`). Copy the entire `dist/notaya` directory (or extract `dist/notaya.zip`) into your skills folder. Keep its JavaScript chunks alongside the CLI. Run setup once in that directory (requires initial network access for npm dependencies, use `npm run setup -- --diagrams` for diagram-only setups without TeX or Poppler). The archive includes checksum-verified Caveat and its SIL Open Font License. The compiled version needs Node 20+ and production dependencies. It uses the same TeX and Poppler tools as the source version.

```bash
SKILL_ROOT=/absolute/path/to/notaya
npm --prefix "$SKILL_ROOT" run setup
node "$SKILL_ROOT/scripts/notaya.mjs" generate "$SKILL_ROOT/examples/learning/tiles" ./my-guide
```

The CLI resolves relative guide and output paths from your workspace. Set `NOTAYA_CACHE_DIR` to override the reusable diagram cache under `$XDG_CACHE_HOME/notaya` or `~/.cache/notaya`. From the checkout run `npm run check:skill` for metadata and links. Run `npm run test:install` after packaging for a clean, isolated installation test.

## What it does

- **Diagrams**: spec JSON to Excalidraw-style SVG/PNG (roughjs + resvg).
  Layer containers, semantic arrows, text that never overflows its block.
- **Pixel-perfect audit**: no line crosses a component, no shared lanes,
  no title/footer collisions. The feedback loop audits geometry, pixel crossings, and text fit and checks deterministic rendering.
- **Typography**: 12 pt Latin Modern Roman text with 22 mm side margins, distinct heading hierarchy,
  flush-left paragraph starts, dedicated contents and fresh lesson pages in standard books, letterspaced running header,
  centred figures with handwritten Caveat labels, and no em dashes.
- **Verification**: compile until references settle, check warnings, render pages, look at them.
- **Editable exports**: every diagram also exports to native `.excalidraw`
  (bound arrows, bound text) and Mermaid DSL, from the same audited spec.

## Quick start (without an agent)

```bash
npm install
npx tsx scripts/environment/fetch-font.ts                  # Caveat for all diagrams
npx tsx scripts/environment/doctor.ts                      # probe Node / font / TeX / Poppler
npx tsx scripts/diagrams/audit-lines.ts examples/diagrams/architecture/cache.spec.json
npx tsx scripts/diagrams/diagrams.ts examples/diagrams/architecture/cache.spec.json examples/diagrams/architecture/cache.png
npx tsx scripts/diagrams/verify.ts examples/diagrams/architecture/cache.spec.json   # machine-readable report
npm test                                             # edge-case tests
npx tsx scripts/pdf/build-pdf.ts your-notes.tex     # needs pdfLaTeX
```

Requirements: Node.js 20+. For PDF compilation, pdfLaTeX (TinyTeX or TeX Live).
Install Poppler utilities for full verification. Without TeX, Notaya still
delivers the `.tex` source and diagram files.

## Layout

| Path | Purpose |
|---|---|
| `SKILL.md` | Agent instructions and triggers |
| `agents/` | Codex discovery metadata |
| `tools/` | Distribution build, link validation and isolated installation tests |
| `scripts/` | TypeScript pipeline: diagrams, audit, feedback loop, doctor, build |
| `references/` | Diagram rules, spec format, typography, troubleshooting |
| `assets/` | LaTeX style, templates and shared defaults |
| `examples/` | Sample spec and generated diagrams |
| `tests/` | Real-world edge-case tests |

## Example gallery

### Two ways to teach from first principles

Select a page to read it at full size. The [math lesson](examples/learning/tiles/guide.yaml) builds multiplication from equal rows. The [history lesson](examples/learning/history/main.tex) asks what a date can tell us about the fall of Western Rome.

| Counting a tiled floor | What ended in 476? |
| --- | --- |
| [![A worked example, a hint and an independent tile-counting problem](examples/gallery/tiles.png)](examples/gallery/tiles.png) | [![A history lesson comparing the end of an office with changes in everyday life](examples/gallery/history.png)](examples/gallery/history.png) |

### Binary search

![A target smaller than the middle value goes left. A match returns its index. A larger target goes right.](examples/gallery/search.png)

Try searching for **13** in **[2, 5, 8, 13, 21]**. The middle value is 8. Which values can you rule out after one comparison?

### Recording and playing sound

![A microphone produces a signal that is digitised, stored as samples and reconstructed for a speaker.](examples/gallery/sound.png)

### One path through the water cycle

![Ocean water evaporates, forms clouds and falls as rain on land. Rivers carry water back to the ocean.](examples/gallery/water.png)

Edit the [binary search layout](examples/diagrams/search.spec.json), [audio flow](examples/diagrams/sound.yaml) or [water cycle](examples/diagrams/water.yaml) to create your own diagrams.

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
- [github/awesome-copilot](https://github.com/github/awesome-copilot)
  excalidraw-diagram-generator and
  [coleam00/excalidraw-diagram-skill](https://github.com/coleam00/excalidraw-diagram-skill)
  for editable-output and multi-zoom ideas; [Eraser](https://eraser.io)
  and [Mermaid](https://mermaid.js.org) for diagram-type coverage and DSL export.
- The [Agent Skills](https://agentskills.io) format and the
  [skills CLI](https://github.com/vercel-labs/skills) for making skills
  installable with one command.
- LaTeX, TinyTeX, and Poppler for typesetting and visual QA.

If Notaya helps you, consider starring or contributing to these projects too.

## License

MIT. See [LICENSE](LICENSE).
