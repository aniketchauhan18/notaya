# Code blocks in notes

Plan D: listings minimal. Colour palette, line numbers, single frame.
No minted (Python + shell escape), no Shiki image (code must stay
selectable), no tcolorbox title bar.

## Style
- Keywords blue bold, types purple, strings dark blue, comments grey
  italic. Custom TypeScript language definition in the template;
  listings ships Java/Python/Go/SQL.
- Indentation: keepspaces, fullflexible columns, tabsize 2, long lines
  break at whitespace with a continuation marker.

## Formatting rule (most important)
Code is fully formatted, never compressed: one statement per line,
nested indentation, blank lines between classes/functions. One-liner
classes are a defect. Trim bodies that do not teach with `// ...`,
but keep the structure readable.

## Filename header
`\codeheader{file-name.ts}` before the listing: plain monospace
filename, no background, no copy icon, starting exactly at the frame's
left border. No copy button: PDFs cannot copy to clipboard reliably;
the code text is selectable, which is the copy mechanism.

## Checklist
- Caption states what the block proves, like figures.
- Header aligns with frame edges; check rendered page at high zoom.
- No line overflows the frame; breaks look intentional.
