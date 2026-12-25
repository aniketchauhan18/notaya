# Fonts and scripts

- Latin: Latin Modern upright (default template).
- Devanagari and CJK need a Unicode engine (XeLaTeX/LuaLaTeX) with
  fontspec and a script font; pdfLaTeX will report missing glyphs.
- Never ship silent missing glyphs: build-pdf warnings must be read.
- Diagram labels use Caveat; fetch it with scripts/fetch-font.ts.
- Hyphenation language follows the document language (babel option).
