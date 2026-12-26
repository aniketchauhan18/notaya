// CLI: probe the environment (Node, TeX tools, Poppler) as JSON.
// pdfLaTeX is the supported engine. Report other tools for diagnostics.
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const caveatFont = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "assets",
  "fonts",
  "Caveat.ttf",
);
const probe = (cmd: string) => {
  try {
    return execSync(`command -v ${cmd}`, { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
};
console.log(
  JSON.stringify(
    {
      node: process.version,
      // Diagram labels render blank without this; fetch with scripts/fetch-font.ts
      caveatFont: existsSync(caveatFont) ? caveatFont : null,
      tectonic: probe("tectonic"),
      pdflatex: probe("pdflatex"),
      latexmk: probe("latexmk"),
      pdftotext: probe("pdftotext"),
      pdffonts: probe("pdffonts"),
      bibtex: probe("bibtex"),
      makeindex: probe("makeindex"),
      supportedEngine: "pdflatex",
      pdftoppm: probe("pdftoppm"),
      pdfinfo: probe("pdfinfo"),
    },
    null,
    2,
  ),
);
