import { local } from "../research/study.js";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));
function report(root: string) {
  const data = read(join(root, "verification.json"));
  const hash = createHash("sha256")
    .update(readFileSync(join(root, "main.pdf")))
    .digest("hex");
  if (data.pdfDigest !== hash || !data.layout?.pages.length) throw Error("Verify this PDF first");
  const hashFile = (p: string) =>
    createHash("sha256")
      .update(readFileSync(local(root, p)))
      .digest("hex");
  if (data.buildDigest !== hashFile("build.json")) throw Error("Reverify changed build");
  for (const [path, value] of Object.entries(read(join(root, "build.json")).files))
    if (hashFile(path) !== value) throw Error("Rebuild changed input " + path);
  return data;
}
function tiles(root: string) {
  const r = report(root);
  const list: string[] = read(join(root, dirname(r.layout.index), "tiles.json"));
  if (list.length !== r.layout.pages.length) throw Error("Incomplete previews");
  return list.map((t) => Buffer.from(t, "base64"));
}
const [mode, root, file] = process.argv.slice(2);
if (!file || !["check", "prepare", "compare", "content", "approve"].includes(mode))
  throw Error(
    "Use prepare|check|content GUIDE REVIEW.json or approve GUIDE CONTENT.json VISUAL.json or compare GUIDE BASELINE",
  );
const r = report(root);
if (mode === "compare") {
  const a = tiles(file),
    b = tiles(root);
  const changedPages = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (
      !a[i] ||
      !b[i] ||
      a[i].length !== b[i].length ||
      a[i].some((v, j) => Math.abs(v - b[i][j]) > 30)
    )
      changedPages.push(i + 1);
  }
  console.log(JSON.stringify({ before: a.length, after: b.length, changedPages }));
} else {
  if (r.status !== "passed") throw Error("Resolve failed or incomplete checks first");
  const template = {
    pdfDigest: r.pdfDigest,
    buildDigest: r.buildDigest,
    reviewer: "",
    pagesReviewed: [],
    warnings: r.warnings,
    findings: r.layout.findings.map(({ preview, ...finding }: Record<string, unknown>) => finding),
    decision: "pending",
  };
  if (mode === "content" || mode === "approve") {
    const areas = [
      "evidence",
      "reasoning",
      "calculations",
      "exercises",
      "figures",
      "beginnerWalkthrough",
      "limitations",
    ];
    const record = {
      pdfDigest: r.pdfDigest,
      buildDigest: r.buildDigest,
      author: "",
      reviewer: "",
      decision: "pending",
      areas: Object.fromEntries(areas.map((a) => [a, ""])),
      manualEquations: r.mathematics.review,
      findings: [] as unknown[],
    };
    if (mode === "content")
      writeFileSync(file, JSON.stringify(record, null, 2) + "\n", { flag: "wx" });
    else {
      const signed = read(file);
      const nonempty = (v: unknown) => typeof v === "string" && !!v.trim();
      if (
        !nonempty(signed.author) ||
        !nonempty(signed.reviewer) ||
        signed.author.trim().toLowerCase() === signed.reviewer.trim().toLowerCase() ||
        !areas.every((k) => nonempty(signed.areas?.[k])) ||
        !Array.isArray(signed.findings) ||
        !signed.findings.every(
          (f: Record<string, unknown>) =>
            f?.resolved === true &&
            ["severity", "location", "evidence", "correction"].every((k) => nonempty(f[k])),
        ) ||
        !isDeepStrictEqual(signed, {
          ...record,
          author: signed.author,
          reviewer: signed.reviewer,
          decision: "approved",
          areas: signed.areas,
          findings: signed.findings,
        })
      )
        throw Error("Content review incomplete, stale or unresolved");
      const visual = read(process.argv[5]);
      checkVisual(visual);
      console.log(
        JSON.stringify({
          approval: "approved",
          pdfDigest: r.pdfDigest,
          content: signed.reviewer,
          visual: visual.reviewer,
        }),
      );
    }
  } else if (mode === "prepare")
    writeFileSync(file, JSON.stringify(template, null, 2) + "\n", { flag: "wx" });
  else {
    checkVisual(read(file));
    console.log("Visual approval matches this PDF and its findings.");
  }
  function checkVisual(signed: { reviewer: string }) {
    const expected = {
      ...template,
      reviewer: signed.reviewer,
      pagesReviewed: r.layout.pages.map((p: { page: number }) => p.page),
      decision: "approved",
    };
    if (
      typeof signed.reviewer !== "string" ||
      !signed.reviewer.trim() ||
      !isDeepStrictEqual(signed, expected)
    )
      throw Error("Stale or incomplete visual approval");
  }
}
