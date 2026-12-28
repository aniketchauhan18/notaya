import { mkdirSync, lstatSync, realpathSync } from "node:fs";
import { dirname, resolve, relative, isAbsolute, sep } from "node:path";
// Parents may exist, but the destination must be new.
export function freshDirectory(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  mkdirSync(path);
}

// Check every component, including links pointing back into the same build.
export function regularFile(root: string, name: string) {
  if (!name || isAbsolute(name) || name.split(/[\\/]/).includes(".."))
    throw Error("Invalid build path " + name);
  const base = realpathSync(root);
  const path = resolve(base, name);
  const parts = relative(base, path).split(sep);
  let current = base;
  for (const part of parts) {
    current = resolve(current, part);
    if (lstatSync(current).isSymbolicLink()) throw Error("Refusing link " + name);
  }
  if (!lstatSync(path).isFile()) throw Error("Expected file " + name);
  return path;
}
