# Code blocks in notes

Use `listings` with the `notaya` style from the template: black only,
single frame, line numbers, long lines break instead of overflowing.
No minted: it needs Python Pygments and shell escape, which breaks the
TypeScript-only, no-shell-escape build. listings is pure LaTeX.

Rules:
- One idea per block, ideally under 25 lines. Trim imports and bodies
  that do not teach; mark elisions with `// ...`.
- Set `language=` (TypeScript is not built in; use JavaScript or define
  keywords). Caption states what the block proves, like figures.
- Code is evidence: show the violation and the fix as a pair when the
  contrast is the lesson.
- Never paste code wider than the measure without breaklines; check the
  rendered page, listings will not warn about ugly breaks.
- Escape nothing inside lstlisting except ending the environment;
  backslashes and braces are literal there.
