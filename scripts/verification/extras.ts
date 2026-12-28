import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { exerciseBlocks } from "../pdf/layout/exercises.js";
import { exerciseSegmentsMatch, normalizePrintedText } from "./exercises.js";
import { digest } from "./manifest.js";
import { regularFile } from "../core/filesystem.js";
import { toolTimeout } from "../core/process.js";
import type { Study } from "../research/schema.js";
import type { packData } from "../authoring/extras.js";

type Pack = ReturnType<typeof packData>;
function inspect(root: string, s: Study, { tasks, files }: Pack) {
  const file = (name: string) => regularFile(root, join("extras", name));
  const read = (name: string) => readFileSync(file(name), "utf8");
  const independent = s.exercises.filter((e) => e.kind === "independent");
  if (!tasks.length) throw Error("No independent tasks");
  const names = Object.keys(files);
  for (const [name, value] of Object.entries(files)) {
    if (read(name) !== value) throw Error("Extras data differs from study: " + name);
  }
  for (const name of ["exercises", "solutions"]) {
    const prompt = name === "exercises";
    const pdf = file(name + ".pdf");
    const layout = read(name + ".layout");
    const order = layout
      .split("\n")
      .map((l) => l.split("|"))
      .filter((cols) => cols[2] === "exercise")
      .map((cols) => cols[3]);
    if (
      !isDeepStrictEqual(
        order,
        tasks.map((t) => (prompt ? t.id : t.answer)),
      )
    )
      throw Error("Incorrect " + name + " count or order");
    const xml = execFileSync("pdftotext", ["-bbox-layout", pdf, "-"], {
      encoding: "utf8",
      timeout: toolTimeout(),
      maxBuffer: 64 * 1024 * 1024,
    });
    const spans = exerciseBlocks(xml, layout, independent).filter(
      (b) => b.field === (prompt ? "prompt" : "solution"),
    );
    for (const [i, span] of spans.entries()) {
      const expected = prompt ? tasks[i].question : tasks[i].solution;
      const structured = prompt ? independent[i].prompt : independent[i].solution;
      const matches = structured
        ? exerciseSegmentsMatch(span.segments, expected, span.field) === "match"
        : normalizePrintedText(span.text) === normalizePrintedText(expected);
      if (span.ambiguous || !matches) throw Error("Cannot verify " + name + " for " + span.id);
    }
    names.push(name + ".pdf", name + ".tex", name + ".layout");
  }
  return {
    buildDigest: digest(regularFile(root, "build.json")),
    files: Object.fromEntries(names.map((name) => [name, digest(file(name))])),
  };
}
export function sealExtras(root: string, study: Study, data: Pack) {
  const receipt = inspect(root, study, data);
  writeFileSync(join(root, "extras/manifest.json"), JSON.stringify(receipt, null, 2), {
    flag: "wx",
  });
}
export function verifyExtras(root: string, study: Study, data: Pack) {
  const saved = JSON.parse(readFileSync(regularFile(root, "extras/manifest.json"), "utf8"));
  const actual = inspect(root, study, data);
  if (!isDeepStrictEqual(saved, actual)) throw Error("Stale extras. Regenerate this bundle.");
  return {
    status: "passed",
    files: Object.keys(actual.files).filter((f) => !f.endsWith(".layout")),
  };
}
