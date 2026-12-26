# Troubleshooting
No TeX: install TinyTeX in workspace, full-path pdflatex, tlmgr one package at a time.
Missing .sty: install named package, recompile. Overfull wider than 2pt fails the build with the offending lines: rewrite, use xurl for URLs, tabularx for tables. Bare URLs in guide.yaml are wrapped automatically. Missing glyph: check log "Missing character",
bundle static font files. Diagram overlap: reroute elbow lanes / feedback outside,
rerun audit-lines. Compile loop cap 5; parse first ! error with line context.

Use pdfLaTeX. Tectonic is currently unsupported. Install Poppler utilities for pdfinfo, pdftotext, pdffonts and pdftoppm. Check npm run doctor. Blank labels require the pinned Caveat font. A failed compile may leave the previous PDF in place. Check the exit code and use a fresh guide directory. Bibliography or index failures require a working bibtex or makeindex on PATH when those features are used.

Unsupported character errors name the character and the guide.yaml field; replace it or use maths markup. Maths markup rejects commands outside the allow-list. A missing bibtex or makeindex reports that it must be installed and put on PATH.
