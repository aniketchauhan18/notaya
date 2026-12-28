# Guide authoring

Start from the [tiles guide](../examples/learning/tiles/guide.yaml) or use `npm run notaya -- init GUIDE`. The scaffold has deliberately empty fields. Complete them using evidence and original teaching content. Put a single guide in each source directory. Use a new output directory outside it. The host agent does the research. The CLI works on local files.

## Inputs

Choose one of two forms per directory.

- Write plain text in `guide.yaml`. The compiler creates the study record and TeX in staging. Keep chapter keys stable when reordering. Each chapter defines one major concept and goal. Use previous chapter keys in `requires`. Give claims, sources and figures their own distinct IDs. Use supplied files relative to the guide. Record the source type, authority, relevance, currency, limitations and access under `quality`. Never label inaccessible evidence as inspected.
- For custom proofs, advanced math or several concepts per chapter, write `study.json` and `main.tex` directly. Existing v1 and v2 guides still build. For v3 add the source quality fields, non-assumed concept definition, motivation, boundary and misconception, and exercise prompt and solution. Require one worked, one guided with a hint and one changed-condition independent exercise per goal. Describe the change in `change`. Anchor each claim with `\\label{claim-id}` in its declared lesson, print its statement and attach its evidence using `\\cite{source-id}` in that paragraph. Include each research gap in the guide. Use literal chapter inputs. Review equations in unsupported macros by hand.

Guide text is safe rich text, never raw TeX: `code` for inline code, **bold**, *italic*, $x + 4$ for maths from an allow-list of commands, lines starting with - or 1. for lists, fenced blocks with a language name for code, and blank lines for paragraphs. Escape a literal dollar, backtick or asterisk with a backslash. Common Unicode such as arrows and less-or-equal is mapped to LaTeX; anything unsupported fails with the character and field named. A chapter body may instead be a list of structured blocks: text, code (lang, caption, filename, source) and table (caption, head, rows) for state traces, where changed cells print bold. Optional guide fields: shortTitle (running head, at most 30 characters), subtitle (a real description, not the audience), language (hyphenation), workspace (blank space under practice questions), glossary (term and meaning) and review (recall questions with answers at the back).

Set YAML depth to foundation, comprehensive (default), advanced, revision, interview or research. Adapt the actual explanations and practice to that level. Select [the layout](typography/profiles.md) separately.

A chapter figure has id, question, caption and spec. The spec points to a relative .spec.json file containing alt text. To create one from [relationships](../examples/diagrams/loan.yaml), run `npm run notaya -- diagrams examples/diagrams/loan.yaml GUIDE/figures`. Inspect the generated panels and use a separate caption for each. Flowcharts accept horizontal, vertical or auto direction. Large flows split by edge batches, so keep related edges adjacent and verify that each panel is understandable alone. Cycle input takes labels and tree input takes root and children. All diagrams require a title and alt text.

## Lesson layout

Write a concise chapter conclusion for the centred takeaway. Write the boundary, misconception, rationale and mistake as self-contained sentences. The template supplies question numbers, section headings and a link to solutions. Avoid repeating these in the text. See [profile rules](typography/profiles.md).

For a worked example about equal groups, a chapter may include `workedGrid: { rows: 3, columns: 4 }`. Choose 1–6 rows and 1–8 columns matching the example. This draws a small vector array beside a short explanation, stacked on narrow pages. Omit it for other topics or long derivations. Use the regular figure workflow for editable diagrams.

## Guide quality gate

The compiler rejects a guide that reuses the identical diagram spec in two lessons or repeats a sentence of eight or more words across lessons, and warns when a lesson body is under 80 words. Figures are optional when a diagram adds no information; when a lesson includes one, it needs its own figure showing its own mechanism, and every lesson needs its own explanation. Retitling the same diagram or copying paragraphs between lessons fails the build.

## Correctness

Use a calculations array for important answers. See the registered result in the tiles example. Give each calculation an id, section, expression and expected decimal string. Set answer to the answer label for a solution. Use optional named decimal inputs, places for half-up rounding, unit for the printed unit and from for conversion. Supported units are ms, s, min, h, mm, cm, m, km, g and kg. Insert `@value(occupied)` into a YAML solution or `\\studyvalue{occupied}` in TeX. Keep the generated values.tex with editable output.

The verifier checks bounded decimal arithmetic, percentages, powers, comparisons and simple fractions in supported TeX math delimiters. It also checks registered results against their physical PDF pages. Review mathematical prose, variable substitutions, symbolic derivations, unsupported environments and problem assumptions separately. Read the mathematics.review list. A consistent record can still contain an incorrect assumption. Check each original passage yourself.

## Commands

Run `npm run notaya -- COMMAND` with one of the following arguments.

| Arguments | Result |
|---|---|
| `validate GUIDE` | Check the study record without rendering |
| `diagrams GUIDE OUT` | Stage and export declared figures |
| `build GUIDE OUT` | Stage and compile |
| `verify OUT` | Check the staged PDF and inputs |
| `generate GUIDE OUT` | Build and verify together |
| `generate GUIDE OUT --extras` | Also make a separate study pack on success |
| `sheet INPUT.txt OUT` | Fit supplied lines on a two-column sheet. Start headings with # and a space |

The optional extras directory contains exercises, solutions, paired task data, cards, concepts, source metadata and a revision schedule. Inspect them separately. Legacy guides rely on simple task paragraphs and may reference the primary PDF. Use v3 for fully specified tasks and definitions. Default delivery is the main PDF. Preserve the working files separately.

## Review and delivery

Read verification.json and open layout.index. Fix failures first. Resolve research and inspection gaps or describe the result as provisional. A passed machine check permits delivery with review status disclosed. It does not grant independent approval. For [visual review](typography/typography.md#visual-review) use the existing prepare and check commands.

For separate content review, run `npm run review -- content OUT content.json` outside the generated report. The reviewer records author and reviewer names, evidence for every area or why it does not apply, and findings with severity, location, evidence, correction and resolved status. Resolve material defects in the source and rebuild. Preserve manualEquations and digests. Only an independent reviewer can set decision to approved. Run `npm run review -- approve OUT content.json visual.json` to check both records against the current PDF and build inputs. Identity is self-declared. Keep private records outside Git. The automated report stays separate from the approval decision.

## Sharing files

Keep each build private. It can include unrelated notes, logs, working TeX files and research material. Run `npm run notaya -- export BUILD NEW_DEST` to deliver only the verified guide PDF. Use `--sources` to include the editable TeX, its supported local inputs and declared figure files. Review their contents before sharing. Custom bibliographies and unrecognized dependencies require manual selection.

Request `--extras` during generation and again during export for the exercises, solutions, flashcards, revision schedule and JSON data. The latter includes source metadata. Run `npm run notaya -- verify BUILD` to recheck the guide and its requested extras. An extras failure blocks that bundle. Main-only export remains available if the guide itself passed. Independent approval is a separate decision.
