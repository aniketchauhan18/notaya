import { regularFile } from "../core/filesystem.js";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { createHash } from "node:crypto";
// A digest binds the staged inputs, auxiliary data and exports to this run.
// It detects accidental edits between compilation and verification.
export function digest(file: string) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
export function manifest(root: string) {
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

export function verifiedBuild(root: string) {
  const read = (name: string) => JSON.parse(readFileSync(regularFile(root, name), "utf8"));
  const report = read("verification.json");
  if (report.pdfDigest !== digest(regularFile(root, "main.pdf")) || !report.layout?.pages.length)
    throw Error("Verify this PDF first");
  if (report.buildDigest !== digest(regularFile(root, "build.json")))
    throw Error("Reverify changed build");
  const build = read("build.json");
  if (!build.ok || !build.files?.["main.pdf"] || !build.files["study.json"])
    throw Error("Incomplete build record");
  const files: Record<string, string> = build.files;
  for (const [name, value] of Object.entries(files)) {
    if (digest(regularFile(root, name)) !== value) throw Error("Rebuild changed input " + name);
  }
  return { report, files };
}
