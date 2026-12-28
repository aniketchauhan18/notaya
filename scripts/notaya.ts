import { resource, diagramCache, enableLocalTools } from "./core/paths.js";
import { doctor } from "./environment/doctor.js";
import { join, resolve, basename, sep } from "node:path";
import { readFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { help, parseArgs } from "./cli/arguments.js";
import { output } from "./cli/output.js";
enableLocalTools();
const argv = process.argv.slice(2);
const json = argv.includes("--json");
const { log, message, finish } = output(json);
async function verify(dir: string) {
  const { verifyGuide } = await import("./verification/guide.js");
  const report = await verifyGuide(join(dir, "study.json"), join(dir, "main.pdf"));
  log(report, "verification");
  if (report.status !== "passed") process.exitCode = 1;
  return report;
}
async function run() {
  if (argv.includes("--version")) {
    const version = JSON.parse(readFileSync(resource("package.json"), "utf8")).version;
    return json ? log({ version }) : message(version);
  }
  if (argv.includes("--help") || argv.length === 0)
    return message(help(argv.find((a) => !a.startsWith("-"))));
  const { cmd, args, src, out } = parseArgs(argv);
  if (cmd === "doctor") return doctor(args, (v) => log(v));
  if (cmd === "export") {
    const { exportGuide } = await import("./verification/export.js");
    return log(
      exportGuide(src, out, {
        extras: args.includes("--extras"),
        sources: args.includes("--sources"),
      }),
    );
  }
  if (cmd === "sheet" && src && out) {
    const { sheet } = await import("./pdf/sheet.js");
    return log(sheet(src, out));
  }
  if (cmd === "diagrams" && /\.ya?ml$/i.test(src)) {
    const { semantic } = await import("./diagrams/semantic.js");
    const dir = out ?? src.replace(/\.ya?ml$/i, "");
    const count = await semantic(src, dir);
    if (json) log({ dest: dir, count });
    if (args.includes("--latex")) {
      const { diagramPdf } = await import("./pdf/diagram-pdf.js");
      log(diagramPdf(dir, count));
    }
    return;
  }
  if (cmd === "review") {
    const { review } = await import("./verification/review.js");
    return review(args, message);
  }
  const { init, stage } = await import("./authoring/author.js");
  const { loadStudy } = await import("./research/study.js");
  if (cmd === "init") return init(src);
  if (cmd === "verify") {
    const report = await verify(src);
    if (
      report.status === "passed" &&
      (existsSync(join(src, "extras")) ||
        JSON.parse(readFileSync(join(src, "build.json"), "utf8")).extrasRequested)
    ) {
      const { checkPack } = await import("./verification/export.js");
      try {
        log({ extras: checkPack(src) });
      } catch (e) {
        log({ extras: { status: "failed", error: String(e) } });
        process.exitCode = 1;
      }
    }
    return;
  }
  const dest = resolve(out ?? join("build", basename(src) + "-" + Date.now()));
  if (existsSync(dest) || dest.startsWith(resolve(src) + sep))
    throw Error("Choose a new output outside the guide");
  const tmp = mkdtempSync(join(tmpdir(), "notaya-author-"));
  try {
    const input = cmd === "diagrams" ? dest : join(tmp, "input");
    const authorWarnings = stage(src, input);
    const { study, errors, warnings } = loadStudy(join(input, "study.json"));
    for (const w of authorWarnings) {
      if (!warnings.some((x) => x.code === w.code && x.path === w.path && x.message === w.message))
        warnings.push(w);
    }
    if (!study || errors.length || cmd === "validate") {
      log({ errors, warnings });
      if (
        !study ||
        errors.length ||
        warnings.some((w) => w.code === "PROVISIONAL" || w.code === "OPEN")
      )
        process.exitCode = 1;
      return;
    }
    const { buildExample, renderFigures } = await import("./verification/guide.js");
    if (cmd === "diagrams") {
      renderFigures(input, study);
      return log({ dest });
    }
    const start = performance.now();
    const result = buildExample(
      input,
      dest,
      diagramCache(),
      authorWarnings,
      args.includes("--extras"),
    );
    log({ ...result, dest, elapsedMs: Math.round(performance.now() - start) }, "build");
    if (cmd === "generate") {
      const report = await verify(dest);
      if (args.includes("--extras") && report.status === "passed") {
        const { extras } = await import("./authoring/extras.js");
        try {
          const path = extras(dest, study);
          log({ extras: json ? { status: "passed", path } : path });
        } catch (e) {
          log({ extras: { status: "failed", error: String(e) } });
          process.exitCode = 1;
        }
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
try {
  await run();
} catch (e) {
  if (json) log({ error: String(e) });
  else console.error(String(e));
  process.exitCode = 2;
} finally {
  finish();
}
