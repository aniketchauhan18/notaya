# Code blocks in notes

Listings minimal (Plan D). Colour palette, single frame, no background, monospaced so columns align, line numbers always. This is the code block style for generated guides; do not substitute a tinted variant.
No minted (Python + shell escape), no Shiki image (code must stay
selectable), no tcolorbox title bar.

## Style
- Keywords blue bold, types purple, strings dark blue, comments grey
  upright. Custom TypeScript and RISC-V language definitions in notaya.sty;
  listings ships Java/Python/Go/SQL.
- Indentation: keepspaces, fullflexible columns, tabsize 2, long lines
  break at whitespace with a continuation marker.

## Formatting rule (most important)
Code is fully formatted, never compressed: one statement per line,
nested indentation, blank lines between classes/functions. One-liner
classes are a defect. Trim bodies that do not teach with `// ...`,
but keep the structure readable.

## Filename header
`\codeheader{file-name.ts}` before the listing: plain monospaced
filename, no background, no copy icon, starting exactly at the frame's
left border. No copy button: PDFs cannot copy to clipboard reliably;
the code text is selectable, which is the copy mechanism.

## Checklist
- Caption states what the block proves, like figures.
- Header aligns with frame edges; check rendered page at high zoom.
- No line overflows the frame; breaks look intentional.
