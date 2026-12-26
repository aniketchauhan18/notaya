import { resource } from "../core/paths.js";
import { z } from "zod";
import { readFileSync } from "node:fs";
const text = z.string().trim().min(1);
const dimension = z.object({
  score: z.union([z.literal(0), z.literal(1), z.literal(2), z.null()]),
  evidence: text,
});
const scores = z.object({
  foundations: dimension,
  research: dimension,
  reasoning: dimension,
  practice: dimension,
  figures: dimension,
  pdf: dimension,
});
const run = z.object({
  trial: z.enum(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O"]),
  version: z.enum(["baseline", "candidate"]),
  attempt: z.number().int().min(1).max(3),
  commit: text,
  model: text,
  host: text,
  access: text,
  date: z.iso.date(),
  artifacts: text,
  reviewer: text,
  routePassed: z.boolean(),
  criticalDefects: z.array(text),
  scores: scores.optional(),
  metrics: z
    .object({
      elapsedMs: z.number().nonnegative(),
      toolCalls: z.number().int().nonnegative(),
      manualFields: z.number().int().nonnegative(),
      diagramRepairs: z.number().int().nonnegative(),
      compilations: z.number().int().nonnegative(),
      verificationFailures: z.number().int().nonnegative(),
      sourceCoverage: z.number().min(0).max(1),
      reviewFindings: z.number().int().nonnegative(),
      outputComplete: z.boolean(),
    })
    .optional(),
  machinePassed: z.boolean().optional(),
  pagesReviewed: text.optional(),
});
export type Evaluation = z.infer<typeof run>;
export function evaluate(input: unknown, extended = false) {
  const runs = z.array(run).parse(input);
  const trials = extended
    ? Object.keys(JSON.parse(readFileSync(resource("evals/extended.json"), "utf8")))
    : [..."ABCDEFGHI"];
  if (runs.some((r) => !trials.includes(r.trial))) throw Error("Trial not in requested suite");
  const blockers: string[] = [];
  const missing: string[] = [];
  const versions = new Map<string, string>();
  for (const r of runs) {
    if (versions.has(r.version) && versions.get(r.version) !== r.commit)
      blockers.push(r.version + " mixes revisions");
    versions.set(r.version, r.commit);
  }
  if (versions.has("baseline") && versions.get("baseline") === versions.get("candidate"))
    blockers.push("Compare different commits");
  for (const trial of trials) {
    const expected = trial === "A" || trial === "D" ? 3 : 1;
    for (const version of ["baseline", "candidate"]) {
      const group = runs.filter((r) => r.trial === trial && r.version === version);
      if (group.length > expected) blockers.push(trial + " " + version + " has extra attempts");
      for (let attempt = 1; attempt <= expected; attempt++) {
        const id = trial + " " + version + " " + attempt;
        const matches = group.filter((r) => r.attempt === attempt);
        if (!matches.length) {
          missing.push(id);
          continue;
        }
        if (matches.length > 1) blockers.push(id + " duplicated");
        const r = matches[0];
        const full = extended || "ABCDE".includes(trial);
        if (extended && !r.metrics) missing.push(id + " metrics");
        if (extended && version === "candidate" && r.metrics?.outputComplete === false)
          blockers.push(id + " incomplete guide");
        if (full && !r.scores && r.routePassed) blockers.push(id + " missing review");
        if (version === "baseline") continue;
        const original = runs.find(
          (b) => b.version === "baseline" && b.trial === trial && b.attempt === attempt,
        );
        if (
          original &&
          (original.model !== r.model || original.host !== r.host || original.access !== r.access)
        )
          blockers.push(id + " unmatched environment");
        if (!r.routePassed || r.criticalDefects.length)
          blockers.push(id + " failed route or critical defect");
        if (!full) continue;
        if (!r.machinePassed || !r.pagesReviewed)
          blockers.push(id + " missing build or page checks");
        if (!r.scores) continue;
        const values = Object.values(r.scores).flatMap((x) => (x.score === null ? [] : [x.score]));
        const pilot = trial === "A" || trial === "D";
        if (
          values.length < 5 ||
          Object.entries(r.scores).some(
            ([key, value]) => value.score === null && (key !== "figures" || trial === "A"),
          ) ||
          values.includes(0) ||
          values.reduce<number>((sum, x) => sum + x, 0) < 2 * values.length * (pilot ? 1 : 0.8)
        )
          blockers.push(id + " below learning threshold");
      }
    }
  }
  return {
    status: blockers.length ? "blocked" : missing.length ? "incomplete" : "ready",
    missing,
    blockers,
  };
}
if (
  process.argv[1]
    ?.split(/[\\/]/)
    .pop()
    ?.match(/^evaluate\.[tj]s$/)
) {
  try {
    const report = evaluate(
      JSON.parse(readFileSync(process.argv[2], "utf8")),
      process.argv.includes("--extended"),
    );
    console.log(JSON.stringify(report, null, 2));
    if (report.status !== "ready") process.exitCode = 1;
  } catch (e) {
    console.error(String(e));
    process.exitCode = 2;
  }
}
