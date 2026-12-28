import { fontPath } from "../core/paths.js";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, existsSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildPdf } from "../pdf/build-pdf.js";
export function doctor(
  args: string[],
  output: (report: unknown) => void = (report) => console.log(JSON.stringify(report, null, 2)),
) {
  const probe = (cmd: string) =>
    spawnSync(process.platform === "win32" ? "where" : "which", [cmd], {
      encoding: "utf8",
    }).stdout?.trim() || null;
  const tools = Object.fromEntries(
    [
      "pdflatex",
      "latexmk",
      "tectonic",
      "bibtex",
      "makeindex",
      "pdfinfo",
      "pdftotext",
      "pdffonts",
      "pdftoppm",
    ].map((t) => [t, probe(t)]),
  );
  const font = fontPath;
  const missing = ["fontsize", "tcolorbox", "lmodern", "tocloft", "titlesec", "xurl"].filter(
    (p) => spawnSync("kpsewhich", [p + ".sty"]).status !== 0,
  );
  const capabilities = {
    node: +process.versions.node.split(".")[0] >= 20,
    diagrams: existsSync(font),
    compile: !!tools.pdflatex && !missing.length,
    inspect: !!(tools.pdfinfo && tools.pdftotext && tools.pdffonts),
    preview: !!tools.pdftoppm,
  };
  let full = Object.values(capabilities).every(Boolean) && !!tools.bibtex && !!tools.makeindex;
  let smoke = "not requested";
  if (args.includes("--smoke")) {
    smoke = "unavailable";
    if (full) {
      const dir = mkdtempSync(join(tmpdir(), "notaya-smoke-"));
      try {
        const tex = join(dir, "probe.tex"),
          pdf = join(dir, "probe.pdf");
        writeFileSync(
          tex,
          String.raw`\documentclass[a4paper]{article}\usepackage{notaya}\begin{document}Notaya\end{document}`,
        );
        buildPdf(tex);
        for (const cmd of ["pdfinfo", "pdffonts"]) execFileSync(cmd, [pdf]);
        if (!execFileSync("pdftotext", [pdf, "-"], { encoding: "utf8" }).includes("Notaya"))
          throw Error("Missing test text");
        execFileSync("pdftoppm", ["-png", "-singlefile", pdf, join(dir, "page")]);
        smoke = "passed";
      } catch (e) {
        smoke = String(e);
        full = false;
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }
  const install =
    process.platform === "linux"
      ? "Debian/Ubuntu: sudo apt install texlive-latex-extra texlive-fonts-recommended lmodern poppler-utils"
      : process.platform === "darwin"
        ? "brew install poppler && brew install --cask mactex-no-gui"
        : "Install TeX Live and Poppler on PATH or use the Dockerfile";
  const report = {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    supportedEngine: "pdflatex",
    ...tools,
    caveatFont: capabilities.diagrams ? font : null,
    missing,
    capabilities,
    full,
    smoke,
    browsing: "Check on host",
    repair: full ? undefined : [install, "npm run setup"],
  };
  output(report);
  if (args.includes("--require")) {
    const target = args[args.indexOf("--require") + 1];
    const ok =
      target === "diagrams"
        ? capabilities.node && capabilities.diagrams
        : target === "compile"
          ? capabilities.node && capabilities.compile
          : target === "inspect"
            ? capabilities.node && capabilities.inspect
            : target === "full"
              ? full
              : false;
    if (!ok) process.exitCode = 1;
  }
}
if (
  process.argv[1]
    ?.split(/[\\/]/)
    .pop()
    ?.match(/^doctor\.[tj]s$/)
)
  doctor(process.argv.slice(2));
