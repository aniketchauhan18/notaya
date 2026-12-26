import { readFileSync } from "node:fs";
import { local } from "../research/study.js";
// Inspect literal chapter inputs without executing TeX or resolving macros.
export function manuscript(root: string) {
  const stack = new Set<string>();
  let remaining = 256;
  function load(name: string): string {
    const path = local(root, name);
    if (stack.has(path) || --remaining < 0) throw Error("Recursive or excessive chapter inputs");
    stack.add(path);
    const value = readFileSync(path, "utf8")
      .replace(/\\begin\{(?:lstlisting|verbatim)\}[\s\S]*?\\end\{(?:lstlisting|verbatim)\}/g, "")
      .replace(/(?<!\\)%[^\n]*/g, "")
      .replace(/\\(?:input|include)\{([\w./-]+)\}/g, (raw, file: string) => {
        if (file === "values.tex" || (/\./.test(file.split("/").pop()!) && !file.endsWith(".tex")))
          return raw;
        return load(file.endsWith(".tex") ? file : file + ".tex");
      });
    stack.delete(path);
    return value;
  }
  return load("main.tex");
}
