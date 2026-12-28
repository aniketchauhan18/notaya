import { toolTimeout } from "../core/process.js";
import { freshDirectory } from "../core/filesystem.js";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { buildPdf, notesStyle } from "./build-pdf.js";
import { profileStyle } from "./profiles.js";
import { escapeTex } from "../authoring/author.js";
import { inspectTypography } from "./typography.js";
import { previews } from "./page-review.js";

// A constrained conversion is intentionally independent of the research schema.
export function sheet(src: string, out: string) {
  const text = readFileSync(src, "utf8").trim();
  if (!text) throw Error("Supply the text to typeset");
  freshDirectory(out);
  const tex = join(out, "main.tex"),
    pdf = join(out, "main.pdf");
  writeFileSync(
    join(out, "notaya.sty"),
    profileStyle(readFileSync(notesStyle, "utf8"), "one-page"),
  );
  writeFileSync(
    tex,
    [
      "\\documentclass[twocolumn]{article}",
      "\\def\\notayaplainsheet{}",
      "\\usepackage{notaya}",
      "\\begin{document}",
      ...text
        .split(/\r?\n/)
        .filter(Boolean)
        .map((l) =>
          l.startsWith("# ") ? "\\subsection*{" + escapeTex(l.slice(2)) + "}" : escapeTex(l),
        ),
      "\\end{document}",
    ].join("\n\n"),
  );
  const build = buildPdf(tex);
  if (build.pages !== 1 || /Overfull/.test(readFileSync(join(out, "main.log"), "utf8")))
    throw Error("PAGE_BUDGET: shorten the sheet before delivery");
  const xml = execFileSync("pdftotext", ["-bbox-layout", pdf, "-"], {
    timeout: toolTimeout(),
    encoding: "utf8",
  });
  const size = /<page width="([\d.]+)" height="([\d.]+)">/.exec(xml);
  if (!size || Math.abs(Number(size[1]) - 842) > 1 || Math.abs(Number(size[2]) - 595) > 1)
    throw Error("Unexpected sheet geometry");
  const inspection = inspectTypography(
    xml,
    execFileSync("pdffonts", [pdf], { timeout: toolTimeout(), encoding: "utf8" }),
  );
  const dir = join(out, "pages");
  mkdirSync(dir);
  execFileSync("pdftoppm", ["-png", "-r", "100", pdf, join(dir, "page")], {
    timeout: toolTimeout(),
  });
  const result = {
    profile: "one-page",
    pages: 1,
    inspection,
    index: previews(dir, []).index,
    contentReview: "pending",
  };
  writeFileSync(join(out, "verification.json"), JSON.stringify(result, null, 2));
  return result;
}
