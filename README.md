# Notaya

[![CI](https://github.com/aniketchauhan18/notaya/actions/workflows/ci.yml/badge.svg)](https://github.com/aniketchauhan18/notaya/actions/workflows/ci.yml)

**Turn a topic or your own notes into a printable study guide.**

Notaya is an open-source skill for anyone who wants to learn or teach a subject. Use it with an [Agent Skills](https://agentskills.io) compatible assistant or run the command-line tools directly. Guides include worked examples, practice questions and separate solutions. Diagrams stay editable in Excalidraw and Mermaid.

| How does a cache work? | Counting a tiled floor | What ended in 476? |
| --- | --- | --- |
| [![Cache hits and misses illustrated with two paths and a worked example](examples/gallery/cache.png)](examples/gallery/cache.png) | [![Three rows of four tiles with a worked example and practice questions](examples/gallery/tiles.png)](examples/gallery/tiles.png) | [![A history lesson comparing the end of an office with changes in everyday life](examples/gallery/history.png)](examples/gallery/history.png) |

Select a page to read it at full size. Explore the complete examples in [Cache, 6 pages](examples/learning/cache/), [Tiles, 3 pages](examples/learning/tiles/) and [History, 5 pages](examples/learning/history/).

[Use with an assistant](#use-with-an-assistant) · [Build a guide](#build-from-the-command-line) · [Share a PDF](#share-a-verified-guide) · [Diagram gallery](#diagram-gallery)

## Use with an assistant

Install the skill for a compatible assistant such as Claude Code, Codex or Cursor.

```bash
npx skills add aniketchauhan18/notaya -g
```

Try one of these requests.

- “Use Notaya to teach me caching from scratch. Give me a worked example and a problem to try.”
- “Use only my notes to make a one-page revision sheet.”
- “Draw this process and give me an editable diagram.”

For a new subject, the assistant can research sources, explain prerequisites and build a guide. Web research requires browsing access. For private or offline material, specify which files to use. See [portable installation](#portable-installation) to use the compiled skill.

## Build from the command line

You need Node.js 20 or later and npm. PDF generation requires pdfLaTeX from TeX Live or TinyTeX. Install Poppler utilities for full verification. For diagrams alone, use `npm run setup -- --diagrams`.

From a checkout, try these examples. Use a fresh output directory for each build.

```bash
npm run setup
npm run notaya -- generate examples/learning/tiles build/tiles
npm run notaya -- sheet examples/learning/tiles/notes.txt build/sheet
npm run notaya -- diagrams examples/diagrams/loan.yaml build/loan --latex
```

Open `build/tiles/main.pdf` for the guide, `build/sheet/main.pdf` for the single-page version or `build/loan/diagram.pdf` for the diagram. The `--latex` option adds a PDF and TeX source alongside the editable diagram files.

The last command turns [this short YAML file](examples/diagrams/loan.yaml) into a flowchart. Edit the labels or change the direction to `vertical` and rebuild in a fresh folder.

[![A catalogue check leads to recording a loan if the book is available or offering a hold if it is on loan.](examples/gallery/loan.png)](examples/diagrams/loan.yaml)

To create your own guide, follow the [authoring workflow](references/authoring.md) and choose a [page profile](references/typography/profiles.md). Compact guides with up to six chapters combine the introduction and contents when both fit on the first page.

Setup runs `npm ci` and checks the toolchain. On x64 Linux with APT it can extract Poppler locally. For an isolated test environment, run `docker build -t notaya .` and `docker run --rm notaya`.

### Share a verified guide

Treat the build directory as private. It may contain everything in the original guide folder, including unrelated files. Export to a new directory outside the build. The first command below uses the Tiles build from the quick start.

```bash
npm run notaya -- export build/tiles delivery/tiles
npm run notaya -- generate examples/learning/tiles build/practice --extras
npm run notaya -- export build/practice delivery/practice --sources --extras
```

The default export contains only `main.pdf`. Add `--sources` for editable TeX and supported local dependencies. Custom bibliographies may need manual selection. Add `--extras` for separately verified exercises, solutions, flashcards, revision plans and JSON data, including source metadata. Review source files and metadata before sharing them. The CLI checks the build digests and reports pending independent approval.

For automation, run `npm run --silent notaya -- generate examples/learning/tiles build/automated --json`. This writes one JSON document to stdout. Exit code 0 means success, 1 indicates failed or incomplete checks, and 2 indicates invalid arguments or a runtime error. Use `--help`, `generate --help` and `--version` for discovery. Set `NOTAYA_TIMEOUT_MS` to adjust the two-minute default per PDF tool call.

### Existing TeX projects

The commands below build and check an existing guide directory. Use the [cache lesson](examples/learning/cache/main.tex) or [history lesson](examples/learning/history/main.tex) as a starting point. See the [study record format](references/research/study-record.md).

```bash
npm run verify:study -- examples/learning/cache/study.json
npm run build:example -- examples/learning/cache build/cache
npm run verify:guide -- build/cache/study.json build/cache/main.pdf
```

Use a fresh output directory for each build. Replace each occurrence of the guide name in the commands with `history` for the no-figure example. The output contains the PDF, TeX, JSON record, auxiliary files and declared exports. Verification writes extracted text, page previews and `verification.json`. A build manifest detects changed files. Share the PDF and editable sources, keeping diagnostic files private where appropriate.

The v3 examples verify claim locations and exercise text in the PDF. The study check connects every goal to a research question, records search decisions, distinguishes supporting and contrary evidence, and checks derivations and practice coverage. See the [research workflow](references/research/research.md). The guide check compares the compiled labels, citations, figures and exports and runs Poppler. A provisional guide cannot pass final verification. Review the actual sources and inspect every page before delivery. Automated checks cannot judge teaching quality. See the [review instructions](references/authoring.md#review-and-delivery).

For release comparisons run `npm run evaluate -- path/to/results.json` with a caller-provided results file. Keep evaluation records outside the repository.

## Typography and print checks

Use the [notes template](assets/latex/notes-template.tex) with [notaya.sty](assets/latex/notaya.sty). Guide builds include the style file in the output. Keep it beside the TeX source when editing elsewhere. The standalone build command can also find the bundled style.

The [typography guide](references/typography/typography.md) covers title pages, running headers, lesson headings, exercises, captions and references. Full verification uses Poppler including pdffonts. The typography report shows estimated line length, minimum text clearance and embedded fonts. Review any warnings alongside the rendered previews.

Open the contact sheet listed under `layout.index` in `verification.json`. See [visual review](references/typography/typography.md#visual-review) for comparing builds, interpreting measurement crops and recording approval for an exact PDF.

## Portable installation

From a source checkout run `npm ci` and `npm run package:skill` (maintainers need `zip` and `unzip` to build and test `dist/notaya.zip`). Copy the entire `dist/notaya` directory (or extract `dist/notaya.zip`) into your skills folder. Keep its JavaScript chunks alongside the CLI. Run setup once in that directory (requires initial network access for npm dependencies, use `npm run setup -- --diagrams` for diagram-only setups without TeX or Poppler). The archive includes checksum-verified Caveat and its SIL Open Font License. The compiled version needs Node 20+ and production dependencies. It uses the same TeX and Poppler tools as the source version.

```bash
SKILL_ROOT=/absolute/path/to/notaya
npm --prefix "$SKILL_ROOT" run setup
node "$SKILL_ROOT/scripts/notaya.mjs" generate "$SKILL_ROOT/examples/learning/tiles" ./my-guide
```

The CLI resolves relative guide and output paths from your workspace. Set `NOTAYA_CACHE_DIR` to override the reusable diagram cache under `$XDG_CACHE_HOME/notaya` or `~/.cache/notaya`. From the checkout run `npm run check:skill` for metadata and links. Run `npm run test:install` after packaging for a clean, isolated installation test.

## Check and export a diagram

The diagram audit checks for lines through boxes, perpendicular crossings, shared lanes and label collisions. Inspect the rendered result to confirm the arrows convey the intended meaning.

```bash
mkdir -p build
spec=examples/diagrams/architecture/cache.spec.json
npx tsx scripts/diagrams/verify.ts "$spec"
npx tsx scripts/diagrams/diagrams.ts "$spec" build/cache.png
npx tsx scripts/diagrams/exports/export-excalidraw.ts "$spec" build/cache.excalidraw
npx tsx scripts/diagrams/exports/export-mermaid.ts "$spec" build/cache.mmd
```

## Layout

| Path | Purpose |
|---|---|
| `SKILL.md` | Agent instructions and triggers |
| `agents/` | Codex discovery metadata |
| [Developer architecture](docs/architecture.md) | Pipeline, module responsibilities and release checks |
| `tools/` | Distribution build, link validation and isolated installation tests |
| `scripts/` | TypeScript pipeline: diagrams, audit, feedback loop, doctor, build |
| `references/` | Diagram rules, spec format, typography, troubleshooting |
| `assets/` | LaTeX style, templates and shared defaults |
| `examples/` | Sample spec and generated diagrams |
| `tests/` | Real-world edge-case tests |

## Diagram gallery

### Binary search

![A target smaller than the middle value goes left. A match returns its index. A larger target goes right.](examples/gallery/search.png)

Try searching for **13** in **[2, 5, 8, 13, 21]**. The middle value is 8. Which values can you rule out after one comparison?

### Recording and playing sound

![A microphone produces a signal that is digitised, stored as samples and reconstructed for a speaker.](examples/gallery/sound.png)

### One path through the water cycle

![Ocean water evaporates, forms clouds and falls as rain on land. Rivers carry water back to the ocean.](examples/gallery/water.png)

Edit the [binary search layout](examples/diagrams/search.spec.json), [audio flow](examples/diagrams/sound.yaml) or [water cycle](examples/diagrams/water.yaml) to create your own diagrams.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to add examples, improve typography or report a problem.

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
