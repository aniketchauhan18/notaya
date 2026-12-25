# Troubleshooting
No TeX: install TinyTeX in workspace, full-path pdflatex, tlmgr one package at a time.
Missing .sty: install named package, recompile. Overfull: microtype, emergencystretch,
xurl for URLs, tabularx for tables. Missing glyph: check log "Missing character",
bundle static font files. Diagram overlap: reroute elbow lanes / feedback outside,
rerun audit-lines. Compile loop cap 4; parse first ! error with line context.
