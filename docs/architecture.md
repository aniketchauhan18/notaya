# How Notaya builds a guide

The source entry point is [scripts/notaya.ts](../scripts/notaya.ts). The portable CLI runs the same code as an ES module. Keep the public entry points stable when moving internal functions. The four short scripts at the root of `scripts/` for diagrams, line auditing, repeat rendering and font setup forward older command paths.

## Request and output paths

1. [CLI parsing](../scripts/cli/arguments.ts) checks the command, supported options and argument count. [Output](../scripts/cli/output.ts) collects results when the caller requests JSON. [Resource paths](../scripts/core/paths.ts) find assets from the skill root even if the caller runs from another directory.
2. [Authoring](../scripts/authoring/author.ts) copies a single guide into a private staging directory and rejects symbolic links. YAML goes through the schema, lesson quality checks, inline parser and block renderers. Existing TeX projects use their own study record.
3. [Study validation](../scripts/research/study.ts) checks the research record, prerequisite order, evidence and calculations. The host assistant performs research. The CLI reads the record locally.
4. [Guide compilation](../scripts/verification/guide.ts) builds figures, compiles TeX, retries a compact contents overflow once and records the file digests in build.json. [Figure rendering](../scripts/verification/figures.ts) checks cached bytes before reuse. A cache miss rebuilds the PNG and SVG.
5. Verification runs Poppler, checks printed exercise spans, evaluates layout and PDF navigation, and writes verification.json. The layout modules separate coordinates, exercise extraction and navigation. A successful machine check still needs human content and visual review.
6. [Extras](../scripts/authoring/extras.ts) produce separate materials on request. [Supplementary verification](../scripts/verification/extras.ts) checks task order, printed text and data files. The extras manifest links those files to the main build. The main PDF remains deliverable independently.
7. [Export](../scripts/verification/export.ts) checks the saved verification result and build digests, selects requested files, checks the copies and renames a temporary sibling directory. Working builds may include private notes. Only share the selected delivery folder.

## Maintenance

Use the [contributor checks](../CONTRIBUTING.md) before packaging. The ZIP builder uses Git's file list, so include new modules and referenced assets in the change. Keep the diagram cache key in sync with renderer dependencies. Track regressions with small input fixtures and fail on the specific diagnostic under test. For layout changes, compare rendered pages across profiles, including compact overflow and mobile text wrapping.

The Linux guides job requires all PDF tests. The platform matrix covers basic CLI operations. Record the test count, skipped tests, versions, example warnings and any manual review separately for each release.
