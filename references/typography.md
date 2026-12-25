# Typography
Latin Modern upright only. parno paragraph indent, 6pt paragraph gap, linespread 1.18, justified,
emergencystretch 2em. Lists leftmargin 2.2em labelsep 0.7em. Captions small, bold
label, labelsep period, margin 0.6cm. Boxes square, thin black frame, white fill.
Header: title left, series right, full-width 0.4pt rule under header, footer page
number centered. Title page centered, no eyebrow/rule/author. Abstract page, contents
own page. References xurl, urlstyle same, URL own line, raggedright, itemsep 6pt.

## Research-backed refinements (Bringhurst / Butterick)
- Measure: 45-75 chars/line, ~66 ideal. A4 side margins 2.2cm.
- Leading 120-145% of type size: linespread 1.18 at 11pt.
- Paragraph no paragraph indent, 6pt paragraph gap (never both indent + spacing); first paragraph
  after a heading NOT indented (no indentfirst).
- Section spacing 26pt before / 9pt after; subsection 18/6. Hierarchy by size+space.
- Widow/club penalties 10000; hyphenpenalty 500; frenchspacing (one space after period).
- Float spacing: textfloatsep 18pt, intextsep/floatsep 16pt. Figures centred, content
  auto-centred on canvas, width = textwidth.

- Side margins 2.2cm: less left/right padding even if the measure widens.

## Text UI polish
- Letterspaced uppercase running header (small, lsstyle) over full-width rule.
- Section headings 13pt bold, number separated by 1em; hierarchy by size+space.
- TOC via tocloft: 6pt before each section entry, normal fonts, dotted leaders.
- Pull-quote macro available; lettrine available for drop caps on openers.
- PDF metadata must match the actual document (title/subject), never stale template text.
- Contents entries are never bold: cftsecfont/cftsecpagefont normalfont.
- Heading hierarchy must be visibly distinct: section 13pt bold, subsection
  12pt bold, subsubsection 11pt bold. Never same size across levels.

## Print rules (Typography Handbook)
- Type scale from one ratio: print minor-third 1.2, body 11/14.5pt, headings
  13/16 (section), 12/15 (subsection), 11 bold (subsubsection), caption ~8.5-10.
  Adjacent levels differ by >=1.15x or by weight/face.
- Margin hierarchy: bottom largest (2.8cm), top 2.2, sides 2.2.
- Proximity: heading space above >=2x space below (26pt/9pt).
- Justified only with hyphenation; headings never hyphenated/justified.
- Captions/footnotes small (7.5-8.5pt target), nothing readable below 6pt.
- Caps/running heads tracked 5-12%; lowercase body never letterspaced.
- Curly quotes, one space after full stop, numbers stay with units.
- Measure don't guess: inspect rendered PDF pages, report measured values.
- Abstract is full text width, aligned exactly with body pages (no quotation
  inset); heading centred 15pt, body flush left/right with the text column.
