# Fonts and scripts

- Latin: Latin Modern upright (default template).
- Devanagari and CJK need a Unicode engine (XeLaTeX/LuaLaTeX) with
  fontspec and a script font; pdfLaTeX will report missing glyphs.
- Never ship silent missing glyphs: build-pdf warnings must be read.
- Diagram titles and labels use handwritten Caveat in guides and standalone drawings. Run `npx tsx scripts/environment/fetch-font.ts` if the font is missing. Figure captions use Latin Modern Roman.
- Hyphenation language follows the document language (babel option).
