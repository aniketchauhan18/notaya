import { toolTimeout } from "../core/process.js";
import { resource } from "../core/paths.js";
import { spawnSync } from "node:child_process";
import { basename, dirname, join, resolve, delimiter } from "node:path";
import {
  mkdtempSync,
  readFileSync,
  existsSync,
  copyFileSync,
  rmSync,
  statSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";

export const notesStyle = resource("assets/latex/notaya.sty");

export function buildPdf(tex: string, engine = "pdflatex", output?: string) {
  const input = resolve(tex),
    cwd = dirname(input),
    name = basename(input, ".tex");
  if (!tex.endsWith(".tex") || !existsSync(input)) throw Error("Expected a readable .tex file");
  if (/tectonic/i.test(basename(engine))) throw Error("Tectonic unsupported. Use pdfLaTeX.");
  if (engine.includes("/")) engine = resolve(engine);
  const dir = mkdtempSync(join(tmpdir(), "notaya-"));
  const file = (ext: string) => join(dir, name + "." + ext);
  const read = (ext: string) => (existsSync(file(ext)) ? readFileSync(file(ext), "utf8") : "");
  function run(cmd: string, args: string[], where = dir) {
    const env = {
      ...process.env,
      TEXINPUTS: (process.env.TEXINPUTS ?? "") + delimiter + dirname(notesStyle),
      BIBINPUTS: cwd + delimiter + (process.env.BIBINPUTS ?? ""),
      BSTINPUTS: cwd + delimiter + (process.env.BSTINPUTS ?? ""),
    };
    const result = spawnSync(cmd, args, {
      cwd: where,
      env,
      encoding: "utf8",
      timeout: toolTimeout(),
      maxBuffer: 16 * 1024 * 1024,
    });
    if (result.error)
      throw Error(
        cmd +
          " failed: " +
          result.error.message +
          ((result.error as NodeJS.ErrnoException).code === "ENOENT"
            ? ". Install it and put it on PATH (see npm run doctor)."
            : ""),
      );
    if (result.status !== 0)
      throw Error(cmd + " failed: " + (result.stdout + result.stderr).slice(-1600));
  }
  let bib = "",
    index = "";
  let previousLayout = "";
  try {
    for (let pass = 1; pass <= 5; pass++) {
      run(
        engine,
        [
          "-no-shell-escape",
          "-interaction=nonstopmode",
          "-halt-on-error",
          "-recorder",
          "-output-directory=" + dir,
          "./" + basename(input),
        ],
        cwd,
      );
      const log = read("log"),
        aux = read("aux");
      const instructions = aux
        .split("\n")
        .filter((l) => /^\\(citation|bibdata|bibstyle)\{/.test(l))
        .join("\n");
      const layout = read("layout");
      let changed = layout !== previousLayout;
      previousLayout = layout;
      if (instructions.includes("\\bibdata{") && instructions !== bib) {
        run("bibtex", [name]);
        bib = instructions;
        changed = true;
      }
      const idx = read("idx");
      if (idx && idx !== index) {
        run("makeindex", [name + ".idx"]);
        index = idx;
        changed = true;
      }
      if (
        pass === 1 ||
        changed ||
        /Rerun to get|Label\(s\) may have changed|rerunfilecheck Warning/.test(log)
      )
        continue;
      const failures = log
        .split("\n")
        .filter((l) =>
          /undefined (references|citations)|(?:Citation|Reference).*undefined|Missing character:|multiply defined|multiply-defined labels/i.test(
            l,
          ),
        );
      if (failures.length) throw Error(failures.join("\n"));
      const overfull = [
        ...log.matchAll(/Overfull \\hbox \(([\d.]+)pt too wide\)[^\n]*(?:\n[^\n]*)?/g),
      ]
        .filter((m) => Number(m[1]) > 2)
        .map((m) => m[0].trim());
      if (overfull.length) throw Error("Overfull lines wider than 2pt:\n" + overfull.join("\n"));
      const pages = Number(/Output written on [\s\S]*?\((\d+) pages?[,)]/.exec(log)?.[1]);
      if (!pages || !statSync(file("pdf")).size) throw Error("Empty PDF or missing page count");
      const warnings = log.split("\n").filter((l) => /Overfull|Warning:/.test(l));
      for (const f of readdirSync(dir))
        if (f.startsWith(name + ".")) copyFileSync(join(dir, f), join(output ?? cwd, f));
      return { ok: true, pages, pass, warnings };
    }
    throw Error("References, layout or generated files did not settle after 5 passes");
  } catch (error) {
    if (existsSync(file("log"))) copyFileSync(file("log"), join(cwd, name + ".log"));
    throw error;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
if (
  process.argv[1]
    ?.split(/[\\/]/)
    .pop()
    ?.match(/^build-pdf\.[tj]s$/)
) {
  const args = process.argv.slice(2).filter((a) => a !== "--json");
  if (!args[0] || args.length > 2) {
    console.error("usage: build-pdf.ts <file.tex> [pdflatex-path] [--json]");
    process.exit(2);
  }
  try {
    console.log(JSON.stringify(buildPdf(args[0], args[1]), null, 2));
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: String(e) }));
    process.exitCode = 1;
  }
}
