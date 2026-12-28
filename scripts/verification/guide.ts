import { previewHashes, previousPreview } from "../pdf/preview-cleanup.js";
import { toolTimeout } from "../core/process.js";
import { compactContents } from "../authoring/author.js";
import { manuscript } from "../authoring/manuscript.js";
import { delivery } from "./delivery.js";
import { profileStyle } from "../pdf/profiles.js";
import { checkEquations } from "./calculation.js";
import { passages } from "../research/passage.js";
import { checkLayout, exerciseBlocks, navigation } from "../pdf/layout-check.js";
import { previews } from "../pdf/page-review.js";
import { inspectTypography } from "../pdf/typography.js";
import {
  cpSync,
  copyFileSync,
  existsSync,
  lstatSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { execFile } from "node:child_process";
import { promisify, isDeepStrictEqual } from "node:util";
import {
  researchSummary,
  loadStudy,
  local,
  type Study,
  type Diagnostic,
} from "../research/study.js";
import { toExcalidraw } from "../diagrams/exports/export-excalidraw.js";
import { toMermaid } from "../diagrams/exports/export-mermaid.js";
import { buildPdf, notesStyle } from "../pdf/build-pdf.js";
import { digest, manifest } from "./manifest.js";
import { figure, renderFigures } from "./figures.js";
import { exerciseSegmentsMatch } from "./exercises.js";
export * from "./exercises.js";
export { renderFigures } from "./figures.js";
const read = (path: string) => readFileSync(path, "utf8");
const write = (path: string, value: unknown) =>
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
function compileGuide(root: string, study: Study) {
  const tex = join(root, "main.tex");
  if (study.profile !== "compact" || !existsSync(join(root, "guide.yaml"))) return buildPdf(tex);
  const source = read(tex);
  if (!source.split("\n").includes(compactContents)) return buildPdf(tex);

  // Keep trial auxiliaries out of the final build, especially the previous .toc.
  const trial = mkdtempSync(root + "-contents-");
  try {
    const result = buildPdf(tex, "pdflatex", trial);
    const markers = read(join(trial, "main.layout")).split("\n");
    const fits = ["contents-list", "contents-end"].every((kind) =>
      markers.some((line) => line.startsWith("1|") && line.includes("|" + kind + "|opening|")),
    );
    if (fits) {
      for (const file of readdirSync(trial)) copyFileSync(join(trial, file), join(root, file));
      return result;
    }
    writeFileSync(tex, source.replace("\n" + compactContents + "\n", "\n\\tableofcontents\n"));
    return buildPdf(tex);
  } finally {
    rmSync(trial, { recursive: true, force: true });
  }
}

export function buildExample(
  source: string,
  out: string,
  cache?: string,
  authorWarnings: Diagnostic[] = [],
  extrasRequested = false,
) {
  const root = resolve(out);
  if (existsSync(root)) throw Error("Choose a fresh output directory: " + root);
  const { study, errors } = loadStudy(join(source, "study.json"));
  if (!study || errors.length) throw Error(JSON.stringify(errors));
  cpSync(source, root, {
    recursive: true,
    filter: (p) => {
      if (lstatSync(p).isSymbolicLink()) throw Error("Refusing symbolic link: " + p);
      return true;
    },
  });
  const style = join(root, "notaya.sty");
  if (!existsSync(style) && read(join(root, "main.tex")).includes("\\usepackage{notaya}"))
    cpSync(notesStyle, style);
  if (study.profile && study.profile !== "book")
    writeFileSync(style, profileStyle(read(style), study.profile));
  renderFigures(root, study, cache);
  if (study.calculations?.length)
    writeFileSync(
      join(root, "values.tex"),
      study.calculations
        .map(
          (c) =>
            "\\expandafter\\def\\csname result" +
            c.id +
            "\\endcsname{" +
            c.expected +
            (c.unit ? "~" + c.unit : "") +
            "}",
        )
        .join("\n"),
    );
  const result = compileGuide(root, study);
  write(join(root, "build.json"), {
    ...result,
    ...(authorWarnings.length ? { authorWarnings } : {}),
    ...(extrasRequested ? { extrasRequested } : {}),
    files: manifest(root),
  });
  return result;
}
export async function verifyGuide(path: string, pdf: string) {
  const root = dirname(resolve(path)),
    { study: s, errors, warnings } = loadStudy(path);
  const fail = (code: string, path: string, message: string) => {
    errors.push({ code, path, message });
  };
  let preview: string | undefined;
  let layout;
  let pdfDigest;
  let learning;
  let mathematics;
  const ratios = new Map<string, number>();
  let typography: ReturnType<typeof inspectTypography>["metrics"] | undefined;
  if (s && !errors.length) {
    if (resolve(pdf) !== join(root, "main.pdf") || resolve(path) !== join(root, "study.json"))
      throw Error("Expected staged study.json and main.pdf");
    try {
      const receipt = JSON.parse(read(join(root, "build.json")));
      if (!receipt.ok || !receipt.files?.["main.pdf"] || !receipt.files["study.json"])
        throw Error("Incomplete build record");
      for (const [file, hash] of Object.entries(receipt.files)) {
        const full = local(root, file);
        if (!existsSync(full) || digest(full) !== hash)
          fail("STALE", file, "File changed or missing since build. Rebuild from source.");
      }
      if (Array.isArray(receipt.authorWarnings)) {
        for (const w of receipt.authorWarnings as Diagnostic[]) {
          if (
            w &&
            typeof w.code === "string" &&
            !warnings.some((x) => x.code === w.code && x.path === w.path && x.message === w.message)
          )
            warnings.push(w);
        }
      }
    } catch (e) {
      fail("RECEIPT", path, String(e));
    }
    const base = resolve(pdf).replace(/\.pdf$/, "");
    let aux = "",
      fls = "";
    try {
      aux = read(base + ".aux");
      fls = read(base + ".fls");
      const log = read(base + ".log");
      if (/undefined (references|citations)|Missing character:/.test(log))
        fail("LOG", pdf, "Unresolved references or missing glyphs");
      for (const line of log.split("\n").filter((l) => l.includes("Overfull")))
        warnings.push({ code: "OVERFLOW", path: pdf, message: line });
    } catch (e) {
      fail("BUILD", pdf, String(e));
    }
    const labels = new Map(
      [...aux.matchAll(/^\\newlabel\{([^}]+)\}\{\{.*?\}\{([^}]*)\}/gm)].map((m) => [m[1], m[2]]),
    );
    for (const key of [...s.sections, ...s.figures, ...s.exercises]
      .map((x) => x.id)
      .concat(s.exercises.map((x) => x.answer)))
      if (!labels.has(key)) fail("LABEL", key, "Missing compiled label");
    for (const e of s.exercises)
      if (e.kind === "independent" && Number(labels.get(e.id)) >= Number(labels.get(e.answer)))
        fail("SOLUTION", e.id, "Move solution to a later page");
    const cites = new Set(
      [...aux.matchAll(/\\citation\{([^}]+)\}/g)].flatMap((m) => m[1].split(",")),
    );
    for (const src of s.sources)
      if (!cites.has(src.id) || !aux.includes("\\bibcite{" + src.id + "}"))
        fail("CITATION", src.id, "Missing citation or bibliography entry");
    for (const key of cites)
      if (!s.sources.some((src) => src.id === key))
        fail("CITATION", key, "Missing evidence record");
    for (const f of s.figures) {
      try {
        const { base, spec } = figure(root, f);
        const png = local(root, relative(root, base + ".png"));
        const data = readFileSync(png);
        ratios.set(f.id, data.readUInt32BE(20) / data.readUInt32BE(16));
        const svg = read(base + ".svg");
        if (
          !svg.includes('font-family="Caveat"') ||
          /<text [^>]*font-family="(?!Caveat")/.test(svg)
        )
          fail("DIAGRAM_FONT", f.id, "Restore Caveat labels");
        if (!readFileSync(png).subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")))
          throw Error("Invalid PNG");
        if (
          !fls.split("\n").some((l) => l.startsWith("INPUT ") && resolve(root, l.slice(6)) === png)
        )
          throw Error("PNG not included in PDF build");
        for (const ext of f.exports) {
          const file = local(root, relative(root, base + "." + ext));
          if (
            ext === "excalidraw" &&
            !isDeepStrictEqual(JSON.parse(read(file)), toExcalidraw(spec))
          )
            throw Error("Excalidraw differs from spec");
          if (ext === "mmd" && read(file) !== toMermaid(spec))
            throw Error("Mermaid differs from spec");
        }
      } catch (e) {
        fail("FIGURE", f.id, String(e));
      }
    }
    try {
      const input = resolve(pdf);
      const execute = promisify(execFile);
      const run = async (cmd: string, args: string[]) =>
        (
          await execute(cmd, args, {
            encoding: "utf8",
            env: { ...process.env, LC_ALL: "C" },
            timeout: toolTimeout(),
            maxBuffer: 64 * 1024 * 1024,
          })
        ).stdout;
      const count = Number(/^Pages:\s+(\d+)/m.exec(await run("pdfinfo", [input]))?.[1]);
      if (!count) throw Error("No readable pages");
      // Independent, read-only inspections share the same PDF. Wait for all
      // children even on failure so no preview writer outlives verification.
      preview = mkdtempSync(join(root, "pages-"));
      const checks = await Promise.allSettled([
        run("pdftotext", [input, "-"]),
        run("pdftotext", ["-bbox-layout", input, "-"]),
        run("pdffonts", [input]),
        run("pdftoppm", ["-png", "-r", "100", input, join(preview, "page")]),
      ]);
      const [text, xml, fonts] = checks.map((result) => {
        if (result.status === "rejected") throw result.reason;
        return result.value;
      });
      const source = manuscript(root);
      learning = passages(s, source, text, errors);
      const rawLayout = existsSync(base + ".layout") ? read(base + ".layout") : "";
      mathematics = checkEquations(
        source,
        text,
        s.calculations ?? [],
        errors,
        rawLayout ? rawLayout.split(/\r?\n/) : [],
      );
      writeFileSync(join(root, "extracted.txt"), text);
      if (
        !text.trim() ||
        /\?\?|\u2014|Write the abstract here|\b(TITLE|SERIES|AUTHOR)\b|example\.com/.test(text)
      )
        fail("TEXT", pdf, "Missing text, placeholder, em dash or unresolved reference");
      text
        .split("\f")
        .slice(0, count)
        .forEach((p, i) => {
          if (!p.trim())
            warnings.push({ code: "EMPTY", path: String(i + 1), message: "Inspect empty page" });
        });
      if (readdirSync(preview).length !== count) throw Error("Incomplete previews");
      const inspection = inspectTypography(xml, fonts);
      typography = inspection.metrics;
      for (const family of typography.families)
        if (!/^(LMRoman|LMMono|LMMath|LMEX|LMSymbol|MSAM|MSBM)/.test(family))
          warnings.push({
            code: "FONT_FAMILY",
            path: family,
            message: "Review unexpected font in the Latin Modern profile.",
          });
      warnings.push(...inspection.warnings);
      pdfDigest = digest(input);
      const checked = checkLayout(xml, rawLayout, s, ratios, existsSync(join(root, "guide.yaml")));
      if (s.schemaVersion === 3) {
        for (const span of exerciseBlocks(xml, rawLayout, s.exercises)) {
          const ex = s.exercises.find((x) => x.id === span.id);
          const rawExpected = ex?.[span.field];
          if (!rawExpected) continue;
          const verdict = span.ambiguous
            ? "unverified"
            : exerciseSegmentsMatch(span.segments, rawExpected, span.field, s.calculations);
          if (verdict === "unverified") {
            warnings.push({
              code: "EXERCISE_UNVERIFIED",
              path: span.id,
              message:
                "Review " +
                span.field +
                " on page " +
                span.page +
                "; boundaries or mathematical text could not be resolved",
            });
            continue;
          }
          if (verdict === "mismatch")
            fail(
              "EXERCISE_TEXT",
              span.id,
              "Printed " + span.field + " on page " + span.page + " does not match record",
            );
        }
      }
      await navigation(
        readFileSync(input),
        existsSync(base + ".toc") ? read(base + ".toc") : "",
        checked,
      );
      const { index, tiles } = previews(preview, checked.findings);
      write(join(preview, "tiles.json"), tiles);
      layout = {
        index,
        previewHashes: previewHashes(preview),
        pages: checked.summary,
        findings: checked.findings,
        figures: s.figures.length ? "checked" : "inapplicable",
      };
      for (const f of checked.findings)
        (f.severity === "error" ? errors : warnings).push({
          code: f.code,
          path: f.object,
          message: f.message,
        });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT")
        warnings.push({ code: "INSPECTOR_UNAVAILABLE", path: pdf, message: String(e) });
      else fail("PDF", pdf, String(e));
    }
  }
  const status = errors.length
    ? "failed"
    : layout?.findings.some((f) => f.severity === "unavailable") ||
        warnings.some(
          (w) =>
            w.code === "PROVISIONAL" ||
            w.code === "OPEN" ||
            w.code === "INSPECTOR_UNAVAILABLE" ||
            w.code === "EXERCISE_UNVERIFIED",
        )
      ? "incomplete"
      : "passed";
  const report = {
    delivery: delivery(status, s, errors, warnings, mathematics),
    profile: s?.profile ?? "book",
    buildDigest: existsSync(join(root, "build.json"))
      ? digest(join(root, "build.json"))
      : undefined,
    status,
    errors,
    warnings,
    typography,
    layout,
    pdfDigest,
    research: s ? researchSummary(s) : undefined,
    learning,
    mathematics,
    contentReview: "pending",
    visualReview: "pending",
  };
  const old = layout ? previousPreview(root) : undefined;
  write(join(root, "verification.json"), report);
  if (old) rmSync(old, { recursive: true, force: true });
  if (preview && !layout) rmSync(preview, { recursive: true, force: true });
  return report;
}
