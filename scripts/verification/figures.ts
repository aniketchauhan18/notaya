import { resource, fontPath } from "../core/paths.js";
import {
  copyFileSync,
  mkdtempSync,
  renameSync,
  rmSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { local, type Study } from "../research/study.js";
import { digest } from "./manifest.js";
import { validateSpec, audit, pixelAudit, textOverflows, renderPng } from "../diagrams/diagrams.js";
import { toExcalidraw } from "../diagrams/exports/export-excalidraw.js";
import { toMermaid } from "../diagrams/exports/export-mermaid.js";
import { createHash } from "node:crypto";
const read = (path: string) => readFileSync(path, "utf8");
const write = (path: string, value: unknown) =>
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
type Figure = Study["figures"][number];
export function figure(root: string, f: Figure) {
  const path = local(root, f.spec),
    spec = validateSpec(JSON.parse(read(path)));
  const defects = [...audit(spec), ...pixelAudit(spec), ...textOverflows(spec)];
  if (spec.alt !== f.alt) defects.push("alt text differs");
  if (defects.length) throw Error(f.id + ": " + defects.join(", "));
  return { base: path.slice(0, -".spec.json".length), spec };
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
      let cached = false;
      try {
        const hashes = JSON.parse(read(receipt));
        cached = files.every((ext) => digest(join(folder, "image" + ext)) === hashes[ext]);
      } catch {
        /* A partial or unreadable cache entry is a miss. */
      }
      if (cached) {
        for (const ext of files) copyFileSync(join(folder, "image" + ext), base + ext);
      } else {
        renderPng(spec, base + ".png");
        mkdirSync(folder, { recursive: true });
        const temp = mkdtempSync(join(folder, "write-"));
        try {
          for (const ext of files) copyFileSync(base + ext, join(temp, "image" + ext));
          write(
            join(temp, "hashes.json"),
            Object.fromEntries(files.map((ext) => [ext, digest(base + ext)])),
          );
          for (const file of ["image.png", "image.svg", "hashes.json"])
            renameSync(join(temp, file), join(folder, file));
        } finally {
          rmSync(temp, { recursive: true, force: true });
        }
      }
    }
    write(base + ".excalidraw", toExcalidraw(spec));
    if (f.exports.includes("mmd")) writeFileSync(base + ".mmd", toMermaid(spec));
  }
}
