// CLI: probe the environment (Node, TeX engines, Poppler) as JSON.
// Agents: run first; choose pdflatex/tectonic from what is actually present.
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
      pdftoppm: probe("pdftoppm"),
      pdfinfo: probe("pdfinfo"),
    },
    null,
    2,
  ),
);
