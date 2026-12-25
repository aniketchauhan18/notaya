# Large documents

- Split by chapter: main.tex includes chapters/*.tex; compile from main.
- Bibliography: keep references.bib beside main.tex; build-pdf runs the
  bibtex pass automatically when a .bib file is present.
- Index: load makeidx, mark terms with \index{}, run makeindex between
  passes; build-pdf does this when an .idx file appears.
- Cross-references: label every figure, table, and section; unresolved
  references appear as warnings and must be fixed, never shipped.
- Keep figures in figures/ with spec JSON beside each PNG so diagrams
  can be regenerated and re-audited.
