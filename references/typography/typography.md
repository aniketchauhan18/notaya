# Typography for study PDFs

## Start with the reading task

Decide whether the learner will read a chapter, solve a problem, compare alternatives or scan a revision sheet. Choose a [profile](profiles.md) before drafting. For standard guides, start with [the template](../../assets/latex/notes-template.tex) and [notaya.sty](../../assets/latex/notaya.sty). The package is the single source for typography. Avoid copying the preamble into each chapter.

For a one-page request omit the cover, abstract and contents. On narrow pages, shorten headers, stack paired examples and simplify diagrams. For a dense table, change the orientation or split columns before reducing text size. The standard package is tuned for A4. Different profiles need their own geometry and inspection.

## Standard guide defaults

Open with a title, introduction and objectives on the first page. Follow the [profile rules](profiles.md) for contents and lesson breaks. Keep the first lesson off the contents page. Use Latin Modern Roman for document text, captions and running heads, and Latin Modern Typewriter for code so columns align. Use handwritten Caveat inside diagrams. Use size, weight and spacing for hierarchy. Mathematical symbols retain the matching Latin Modern math fonts.

| Element | Treatment | Inspect |
|---|---|---|
| Page | A4, 28 mm sides, 22 mm top, 24 mm bottom | About 154 mm text column, clear binding and footer |
| Body | Upright Latin Modern, 12 pt body, line spread 1.1 | Comfortable tracking across a full line, no large word gaps |
| Paragraph | Justified, zero first-line indent, 6 pt paragraph gap, ragged bottom | Align every paragraph with the left edge of its text block |
| Opening | Centred 27 pt bold title, 14 pt Roman subtitle, objectives and short contents | Break a long title into meaningful phrases |
| Section | 18 pt bold serif, black section number matching the contents | Keep a heading and its opening lines together |
| Subheadings | 13.5 pt and body-size bold Roman, unnumbered | Keep the hierarchy shallow and wording short |
| Running heads | 9 pt tracked uppercase, short title and current lesson title | Titles must stay apart, with room above the header rule |
| Figure caption | Centre the bold Roman label and caption together beneath the figure | Keep the caption on the figure page and explain the takeaway |
| Navigation | Clickable contents (opening page only for short compact guides), dotted leaders, right-aligned page numbers, PDF bookmarks | Verify destinations after the last compile |

The PDF title and subject come from the first two arguments of \notesinfo. The last two are short running labels. Keep formatting commands out of metadata. For an intentional line break on the cover only, use the optional argument of \notescover.

~~~tex
\documentclass[12pt,a4paper]{article}
\usepackage{notaya}
\notesinfo{Why did western imperial rule end?}
          {Reading evidence about Rome}{Western Rome}{Foundations}
\begin{document}
\notesopening
% Follow the introduction with the contents and first lesson.
\end{document}
~~~

## Make the lesson scannable

- Use \lesson{section-id}{Question} for each lesson. It reserves space for opening lines and flows after the previous lesson. Use \answerkey{section-id}{Solutions} for a separate answer page.
- Use \task{label}{Worked case} and \task{label}{Reasoning} for short inline prompts and answers. Each reserves space for its opening lines. Make the action word distinctive and keep the example beside its explanation.
- Reserve the thin practice frame for an independent question. Use \begin{practice}{exercise-id}{Problem 1} and \end{practice}. Keep it short enough to fit intact. For a multi-page problem use \task with numbered steps. Put independent solutions on a later page with matching answer labels.
- Centre the diagram and the full caption on the same axis. Check the label and text together, including every line of a wrapped caption. Shorten a caption that leaves a single word on the last line. Keep the diagram close to its first discussion and check its smallest label at print size. Place \label after \caption.
- For a multi-line calculation use aligned equations and explain the step that changed. Keep quantities together with a nonbreaking space, for example 10~ms. Use the same convention for Figure~\ref{...} and claim~\cite{...}.
- Put table units in headers, align comparable values and use booktabs rules sparingly. Use [listings](code-blocks.md) for selectable code. Keep filenames with the first lines and break long expressions at meaningful boundaries.
- Set references ragged right. Use \url on a separate line so links can wrap. Avoid shrinking the bibliography just to save a page.

## Verify the rendered document

1. Compile and inspect the final log. Resolve overfull boxes by rewriting, widening a local column or splitting content. Avoid global font reductions and negative spacing tricks.
2. Run the [guide checks](../authoring.md). Inspect the typography entry in verification.json. It reports font embedding, closest extracted text to a sheet edge, and approximate median characters on long lines. The sample includes lines at least 60% of the sheet width with at least seven words and excludes URLs. A missing sample is normal for narrow columns.
3. Treat a median above 85 characters across at least ten samples, text within about 5 mm of an edge, isolated citations or unembedded fonts as review prompts. Inspect the indicated physical page. A page number in the report counts the cover, so it can differ from the printed folio.
4. Scan all thumbnails for density, chapter breaks and stranded material. Zoom in on captions, calculations, the widest table, code and long references. Check that arrows, indices, minus signs and units are distinguishable. The bounding boxes cannot detect collisions in a raster figure or guarantee print readability.
5. If a heading wraps onto a single trailing word, shorten it or balance the phrase. If a question or answer splits awkwardly, move the whole short block. If a header collides, shorten the running labels. Rebuild in a fresh directory and recheck affected pages plus the contents and references.

## Visual review

Use the shared upright A4 style with pdfLaTeX by default. For another format select a [document profile](profiles.md) before building. For every diagram use
`\studyfigure[.8\linewidth]{fig-id}{figures/name.png}{What the diagram shows.}`, sized by content and capped at 35 percent of the text height.
Match the study record ID. The command centres the image and every line of
its caption. It supplies the label. Keep table captions above tables.
A legacy figure can still compile, but a declared figure without positions
leaves inspection incomplete.

After each source change, build in a fresh directory and verify again.
Keep the staged files together, including `main.layout`. Open the file
named by `layout.index` relative to `verification.json`. Select a page to
enlarge it or a finding to see a crop. The red tick marks the measured row.
Compare adjacent pages before adjusting a break. An offset is signed in
millimetres, with negative values to the left. Restore shared centring,
remove local indentation or keep the heading with its first paragraph.
Shorten a crowded caption before changing the type scale.

Occupancy estimates the vertical space used by text, marked figures,
tables and boxes. Inspect sparse pages for unnecessary breaks. A short final
page is fine. Font names and SVG checks cannot establish legibility inside
a raster diagram. Check the actual labels, reading order and arrows.
Inspect the visible contents numbers and follow the links in the PDF.
For unsupported geometry or missing inspection tools, resolve the coverage
gap before requesting approval.

For a reviewed baseline, keep its complete verified directory. Run the
following commands with the relevant directory names. Skip comparison
on the first review.

```sh
npm run review -- compare NEW BASELINE
npm run review -- prepare NEW review.json
```

Comparison samples fixed-size previews and flags changed pages for inspection.
It can miss small details. Review the full pages even when the list is empty.
Keep the review file outside the build directory. The reviewer records their
name in `reviewer`, lists every inspected physical page in ascending order
in `pagesReviewed` and sets `decision` to `approved` only after accepting all
listed warnings and findings. Preserve the digest and finding details.
Run `npm run review -- check NEW review.json` to validate the record.
The check verifies consistency. It cannot authenticate the reviewer or
replace a content review.

## Lesson hierarchy

Use one goal list in the introduction. Present definitions in prose with the term in bold. A short centred conclusion should express the rule or main insight. Explain the boundary and misconception in ordinary sentences. Reserve framed callouts for exceptional material in custom TeX.

Under Worked example, show one question number and keep the answer and reasoning with it. Practice groups the guided and independent questions. A 30 pt number column aligns wrapped prompts. Quick check invites recall. Follow it with a short hint or a Hints section for several questions, then link to Solutions. Keep answers on a fresh page, with matching numbers and no repeated boilerplate labels.

References omit an unknown date instead of printing it, put the address on its own line with \url, and show the access date. Solutions and references are unnumbered. A line wider than the measure by more than 2 pt fails the build.
