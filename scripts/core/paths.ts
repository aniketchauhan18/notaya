import { dirname, join, delimiter, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";

// Locate resources from the running module, including packaged ES modules.
function findRoot() {
  let dir = dirname(fileURLToPath(import.meta.url));
  while (!existsSync(join(dir, "SKILL.md"))) {
    const parent = dirname(dir);
    if (dir === parent) throw Error("Cannot locate Notaya's SKILL.md");
    dir = parent;
  }
  return dir;
}
export const skillRoot = findRoot();
export const resource = (...names: string[]) => join(skillRoot, ...names);
export const defaults: {
  learning: { audience: string; depth: string };
  document: {
    profile: "book";
    width: number;
    height: number;
    left: number;
    right: number;
    top: number;
    bottom: number;
    size: number;
  };
  diagrams: { font: string };
} = JSON.parse(readFileSync(resource("assets/config/defaults.json"), "utf8"));
export const fontPath = resource("assets/fonts", defaults.diagrams.font + ".ttf");
export function diagramCache() {
  return resolve(
    process.env.NOTAYA_CACHE_DIR ||
      join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "notaya"),
    "diagrams",
  );
}
export function enableLocalTools() {
  const bin = resource("node_modules/.bin");
  if (existsSync(bin)) process.env.PATH = bin + delimiter + (process.env.PATH ?? "");
}
