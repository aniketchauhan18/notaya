// CLI: probe the environment (Node, TeX engines, Poppler) as JSON.
// Agents: run first; choose pdflatex/tectonic from what is actually present.
import { execSync } from "node:child_process";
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
