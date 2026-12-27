import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildPdf } from "./build-pdf.js";

// Only generated filenames enter TeX. Labels remain inside the audited PNG.
export function diagramPdf(dir: string, count: number) {
  const tex = join(dir, "diagram.tex");
  const pages = Array.from(
    { length: count },
    (_, i) =>
      String.raw`\noindent\includegraphics[width=\linewidth,height=.95\textheight,keepaspectratio]{figure-${i + 1}.png}`,
  );
  writeFileSync(
    tex,
    [
      "\\documentclass{article}",
      "\\usepackage[a4paper,landscape,margin=15mm]{geometry}",
      "\\usepackage{graphicx}",
      "\\pagestyle{empty}",
      "\\begin{document}",
      "\\centering",
      pages.join("\n\\clearpage\n"),
      "\\end{document}",
    ].join("\n"),
  );
  const result = buildPdf(tex);
  if (result.pages !== count) throw Error("Expected one page per diagram");
  return { ...result, tex, pdf: join(dir, "diagram.pdf") };
}
