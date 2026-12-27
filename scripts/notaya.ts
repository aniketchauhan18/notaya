import { diagramCache, enableLocalTools } from "./core/paths.js";
import { doctor } from "./environment/doctor.js";
import { join, resolve, basename, sep } from "node:path";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
enableLocalTools();
const [cmd, ...args] = process.argv.slice(2);
const [src, out] = args.filter((x) => !x.startsWith("--"));
const log = (v: unknown) => console.log(JSON.stringify(v, null, 2));
async function verify(dir: string) {
  const { verifyGuide } = await import("./verification/guide.js");
  const report = await verifyGuide(join(dir, "study.json"), join(dir, "main.pdf"));
  log(report);
  if (report.status !== "passed") process.exitCode = 1;
  return report;
}
async function run() {
  if (cmd === "doctor") return doctor(args);
  if (cmd === "sheet" && src && out) {
    const { sheet } = await import("./pdf/sheet.js");
    return log(sheet(src, out));
  }
  if (cmd === "diagrams" && src?.endsWith(".yaml")) {
    const { semantic } = await import("./diagrams/semantic.js");
    const dir = out ?? src.slice(0, -5);
    const count = await semantic(src, dir);
    if (args.includes("--latex")) {
      const { diagramPdf } = await import("./pdf/diagram-pdf.js");
      log(diagramPdf(dir, count));
    }
    return;
  }
  if (cmd === "review") {
    process.argv.splice(2, 1);
    await import("./verification/review.js");
    return;
  }
  if (!src || !["init", "verify", "generate", "build", "validate", "diagrams"].includes(cmd))
    throw Error(
      "Use init|validate|diagrams|build|generate|verify GUIDE [OUTPUT], sheet INPUT.txt OUTPUT, doctor [--require diagrams|compile|inspect|full] [--smoke], or review",
    );
  const { init, stage } = await import("./authoring/author.js");
  const { loadStudy } = await import("./research/study.js");
  if (cmd === "init") return init(src);
  if (cmd === "verify") return verify(src);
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
    const result = buildExample(input, dest, diagramCache(), authorWarnings);
    log({ ...result, dest, elapsedMs: Math.round(performance.now() - start) });
    if (cmd === "generate") {
      const report = await verify(dest);
      if (args.includes("--extras") && report.status === "passed") {
        const { extras } = await import("./authoring/extras.js");
        log({ extras: extras(dest, study) });
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
try {
  await run();
} catch (e) {
  console.error(String(e));
  process.exitCode = 2;
}
