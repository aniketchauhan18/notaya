import { resource, fontPath } from "../core/paths.js";
import { compactContents, parseInline, type InlineToken } from "../authoring/author.js";
import { manuscript } from "../authoring/manuscript.js";
import { delivery } from "./delivery.js";
import { profileStyle } from "../pdf/profiles.js";
import { checkEquations } from "./calculation.js";
import { passages } from "../research/passage.js";
import {
  checkLayout,
  exerciseBlocks,
  navigation,
  type ExerciseSegment,
} from "../pdf/layout-check.js";
import { previews } from "../pdf/page-review.js";
import { inspectTypography } from "../pdf/typography.js";
import {
  cpSync,
  mkdirSync,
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
import { validateSpec, audit, pixelAudit, textOverflows, renderPng } from "../diagrams/diagrams.js";
import { toExcalidraw } from "../diagrams/exports/export-excalidraw.js";
import { toMermaid } from "../diagrams/exports/export-mermaid.js";
import { buildPdf, notesStyle } from "../pdf/build-pdf.js";
import { createHash } from "node:crypto";

// A digest binds the staged inputs, auxiliary data and exports to this run.
// It detects accidental edits between compilation and verification.
function digest(file: string) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
function manifest(root: string) {
  const files: Record<string, string> = {};
  function collect(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) collect(path);
      else if (entry.isFile() && path !== join(root, "build.json"))
        files[relative(root, path)] = digest(path);
    }
  }
  collect(root);
  return files;
}

const read = (path: string) => readFileSync(path, "utf8");
export function normalizePrintedText(v: string) {
  return v
    .normalize("NFKC")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[−–]/g, "-")
    .replace(/\u02dc/g, "~")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function expectedExerciseText(
  raw: string,
  calculations?: Study["calculations"],
): { text: string; unresolved: boolean } {
  let unresolved = false;
  let tokens: InlineToken[];
  try {
    tokens = parseInline(raw);
  } catch {
    return { text: "", unresolved: true };
  }
  const render = (list: InlineToken[]): string =>
    list
      .map((tok) => {
        switch (tok.kind) {
          case "text":
            return tok.value
              .normalize("NFKC")
              .replace(/[“”]/g, '"')
              .replace(/[‘’]/g, "'")
              .replace(/[−–]/g, "-")
              .replace(/\u00a0/g, " ");
          case "escape":
          case "url":
            return tok.value;
          case "code":
            return tok.value.normalize("NFKC");
          case "value": {
            const c = calculations?.find((x) => x.id === tok.id);
            return c ? c.expected + (c.unit ? " " + c.unit : "") : "";
          }
          case "bold":
          case "italic":
            return render(tok.tokens);
          case "math":
            if (/\\[a-zA-Z]+/.test(tok.value)) unresolved = true;
            return tok.value
              .normalize("NFKC")
              .replace(/[−–]/g, "-")
              .replace(/\u00a0/g, " ");
        }
      })
      .join("");
  const text = render(tokens).replace(/\s+/g, " ").trim();
  return { text, unresolved };
}
export function exerciseTextMatches(
  actualRaw: string,
  expectedRaw: string,
  field: "prompt" | "solution",
  calculations?: Study["calculations"],
) {
  const actual = normalizePrintedText(actualRaw);
  const { text: expected, unresolved } = expectedExerciseText(expectedRaw, calculations);
  if (unresolved) return true;
  if (field === "prompt")
    return actual === expected || (!expected.endsWith("?") && actual === expected + "?");
  return actual === expected;
}
export function expectedExerciseSegments(
  raw: string,
  calculations?: Study["calculations"],
): { segments: ExerciseSegment[]; unresolved: boolean } {
  let unresolved = false;
  let tokens: InlineToken[];
  try {
    tokens = parseInline(raw);
  } catch {
    return { segments: [], unresolved: true };
  }
  const segments: ExerciseSegment[] = [];
  const pushProse = (text: string) => {
    const clean = text
      .normalize("NFKC")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[−–]/g, "-")
      .replace(/\u00a0/g, " ");
    if (!clean) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.kind === "prose") prev.text += clean;
    else segments.push({ kind: "prose", text: clean });
  };
  const walk = (list: InlineToken[]) => {
    for (const tok of list) {
      switch (tok.kind) {
        case "text":
          pushProse(tok.value);
          break;
        case "escape":
        case "url":
          pushProse(tok.value);
          break;
        case "code":
          segments.push({ kind: "code", text: tok.value.normalize("NFKC") });
          break;
        case "value": {
          const c = calculations?.find((x) => x.id === tok.id);
          pushProse(c ? c.expected + (c.unit ? " " + c.unit : "") : "");
          break;
        }
        case "bold":
        case "italic":
          walk(tok.tokens);
          break;
        case "math":
          if (/\\[a-zA-Z]+/.test(tok.value)) unresolved = true;
          pushProse(tok.value);
          break;
      }
    }
  };
  walk(tokens);
  for (const s of segments) {
    if (s.kind === "prose") s.text = s.text.replace(/\s+/g, " ").trim();
  }
  return {
    segments: segments.filter((s) => s.kind === "code" || s.text.length > 0),
    unresolved,
  };
}
export function exerciseSegmentsMatch(
  actualSegments: ExerciseSegment[],
  expectedRaw: string,
  field: "prompt" | "solution",
  calculations?: Study["calculations"],
): "match" | "mismatch" | "unverified" {
  const { segments: expected, unresolved } = expectedExerciseSegments(expectedRaw, calculations);
  if (unresolved) return "unverified";
  const actualCode = actualSegments.filter((s) => s.kind === "code");
  const expectedCode = expected.filter((s) => s.kind === "code");
  if (!expectedCode.length && !actualCode.length) {
    const actualText = actualSegments.map((s) => s.text).join(" ");
    return exerciseTextMatches(actualText, expectedRaw, field, calculations) ? "match" : "mismatch";
  }
  if (actualCode.length !== expectedCode.length || actualCode.some((c) => c.ambiguous)) {
    return "unverified";
  }
  for (let i = 0; i < expectedCode.length; i++) {
    const actualText = actualCode[i].text.normalize("NFKC").replace(/\u02dc/g, "~");
    const expectedText = expectedCode[i].text;
    if (actualCode[i].wrapped && / {2,}|^ | $/.test(expectedText)) {
      if (actualText !== expectedText) return "unverified";
    } else if (actualText !== expectedText) {
      return "mismatch";
    }
  }
  const actualProse = normalizePrintedText(
    actualSegments
      .filter((s) => s.kind === "prose")
      .map((s) => s.text)
      .join(" "),
  );
  const expectedProse = normalizePrintedText(
    expected
      .filter((s) => s.kind === "prose")
      .map((s) => s.text)
      .join(" "),
  );
  if (actualProse === expectedProse) return "match";
  if (
    field === "prompt" &&
    !expectedRaw.trim().endsWith("?") &&
    (actualProse === (expectedProse ? expectedProse + "?" : "?") ||
      actualProse === (expectedProse ? expectedProse + " ?" : "?"))
  ) {
    return "match";
  }
  return "mismatch";
}
const write = (path: string, value: unknown) =>
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
type Figure = Study["figures"][number];
function figure(root: string, f: Figure) {
  const path = local(root, f.spec),
    spec = validateSpec(JSON.parse(read(path)));
  const defects = [...audit(spec), ...pixelAudit(spec), ...textOverflows(spec)];
  if (spec.alt !== f.alt) defects.push("alt text differs");
  if (defects.length) throw Error(f.id + ": " + defects.join(", "));
  return { base: path.slice(0, -".spec.json".length), spec };
}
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
            maxBuffer: 64 * 1024 * 1024,
          })
        ).stdout;
      const count = Number(/^Pages:\s+(\d+)/m.exec(await run("pdfinfo", [input]))?.[1]);
      if (!count) throw Error("No readable pages");
      // Independent, read-only inspections share the same PDF. Wait for all
      // children even on failure so no preview writer outlives verification.
      const preview = mkdtempSync(join(root, "pages-"));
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
  write(join(root, "verification.json"), report);
  return report;
}
export function renderFigures(root: string, study: Study, cache?: string) {
  for (const f of study.figures) {
    const { base, spec } = figure(root, f);
    if (!cache) {
      renderPng(spec, base + ".png");
    } else {
      const key = createHash("sha256").update(JSON.stringify(spec));
      for (const path of [
        ...(import.meta.url.endsWith(".ts")
          ? ["diagrams", "geometry", "text-measurement"].map((name) =>
              resource("scripts/diagrams", name + ".ts"),
            )
          : [resource("scripts/build-id")]),
        resource("package-lock.json"),
        fontPath,
      ])
        key.update(readFileSync(path));
      const folder = join(cache, key.digest("hex"));
      const files = [".png", ".svg"];
      const receipt = join(folder, "hashes.json");
      if (
        existsSync(receipt) &&
        files.every(
          (ext) =>
            existsSync(join(folder, "image" + ext)) &&
            digest(join(folder, "image" + ext)) === JSON.parse(read(receipt))[ext],
        )
      ) {
        for (const ext of files) copyFileSync(join(folder, "image" + ext), base + ext);
      } else {
        renderPng(spec, base + ".png");
        mkdirSync(folder, { recursive: true });
        for (const ext of files) copyFileSync(base + ext, join(folder, "image" + ext));
        write(receipt, Object.fromEntries(files.map((ext) => [ext, digest(base + ext)])));
      }
    }
    write(base + ".excalidraw", toExcalidraw(spec));
    if (f.exports.includes("mmd")) writeFileSync(base + ".mmd", toMermaid(spec));
  }
}
