import { existsSync, readFileSync, readdirSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { digest } from "../verification/manifest.js";
import { isDeepStrictEqual } from "node:util";

export function previewHashes(dir: string) {
  return Object.fromEntries(readdirSync(dir).map((name) => [name, digest(join(dir, name))]));
}
// Retire only a previously recorded, untouched set of generated previews.
export function previousPreview(root: string) {
  const file = join(root, "verification.json");
  if (!existsSync(file)) return;
  try {
    const { layout } = JSON.parse(readFileSync(file, "utf8"));
    const match = /^(pages-[A-Za-z0-9]{6})\/index\.html$/.exec(layout?.index);
    if (!match || !layout.previewHashes) return;
    const dir = join(root, match[1]);
    if (!lstatSync(dir).isDirectory()) return;
    const names = readdirSync(dir);
    if (
      !names.every(
        (n) =>
          /^(page-\d+\.png|issue-\d+-\d+\.png|index\.html|tiles\.json)$/.test(n) &&
          lstatSync(join(dir, n)).isFile(),
      )
    )
      return;
    if (isDeepStrictEqual(previewHashes(dir), layout.previewHashes)) return dir;
  } catch {
    return;
  }
}
