import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  realpathSync,
  lstatSync,
} from "node:fs";
import { dirname, join, resolve, relative, sep, isAbsolute } from "node:path";
import { regularFile } from "../core/filesystem.js";
import { loadStudy } from "../research/study.js";
import { digest, verifiedBuild } from "./manifest.js";
import { verifyExtras } from "./extras.js";
import { packData } from "../authoring/extras.js";

export function checkPack(root: string) {
  const { study, errors } = loadStudy(regularFile(root, "study.json"));
  if (!study || errors.length) throw Error("Cannot verify extras for invalid study");
  return verifyExtras(root, study, packData(root, study));
}
export function exportGuide(
  root: string,
  destination: string,
  options: { sources: boolean; extras: boolean },
) {
  const base = realpathSync(root);
  const { report, files } = verifiedBuild(base);
  if (report.status !== "passed") throw Error("Resolve failed or incomplete guide checks first");
  const selected = new Map<string, string>();
  function include(name: string) {
    const key = relative(base, regularFile(base, name));
    if (!Object.hasOwn(files, key)) throw Error("Unverified source " + key);
    selected.set(key, files[key]);
  }
  include("main.pdf");
  if (options.sources) {
    const { study, errors } = loadStudy(regularFile(base, "study.json"));
    if (!study || errors.length) throw Error("Cannot export invalid study");
    include("main.tex");
    // Only inputs actually read by TeX are candidates. Never copy the entire staging tree.
    const recorder = readFileSync(regularFile(base, "main.fls"), "utf8");
    if (
      /\\(?:bibliography|addbibresource)\s*\{/.test(
        readFileSync(regularFile(base, "main.tex"), "utf8"),
      )
    )
      throw Error("Select the bibliography and its style manually for this custom project");
    if (!Object.hasOwn(files, "main.fls")) throw Error("Rebuild with TeX recorder enabled");
    for (const line of recorder.split(/\r?\n/)) {
      if (!line.startsWith("INPUT ")) continue;
      const input = line.slice(6);
      const name = relative(base, resolve(base, input));
      if (isAbsolute(name) || name === ".." || name.startsWith(".." + sep)) {
        if (
          !isAbsolute(input) ||
          (/\.(tex|bib|png|jpg|jpeg|pdf)$/i.test(input) && !/(?:texlive|texmf|miktex)/i.test(input))
        )
          throw Error("External TeX dependency " + input);
        continue;
      }
      if (!Object.hasOwn(files, name)) throw Error("Missing recorded dependency " + name);
      if (
        name.split(sep).some((part) => part.startsWith(".")) ||
        !/\.(tex|sty|cls|bib|bst|png|jpg|jpeg|pdf)$/i.test(name)
      )
        throw Error("Select this custom dependency manually: " + name);
      include(name);
    }
    for (const f of study.figures) {
      include(f.spec);
      for (const ext of f.exports) include(f.spec.slice(0, -10) + "." + ext);
    }
  }
  if (options.extras) {
    const pack = checkPack(base);
    for (const file of pack.files) {
      const name = join("extras", file);
      selected.set(name, digest(regularFile(base, name)));
    }
  }
  const dest = resolve(destination);
  if (dest === base || dest.startsWith(base + sep))
    throw Error("Export outside the working directory");
  const parent = dirname(dest);
  mkdirSync(parent, { recursive: true });
  const physical = resolve(realpathSync(parent), relative(parent, dest));
  if (physical === base || physical.startsWith(base + sep))
    throw Error("Export outside the working directory");
  const ensureNew = () => {
    if (lstatSync(dest, { throwIfNoEntry: false })) throw Error("Choose a new export directory");
  };
  ensureNew();
  const temp = mkdtempSync(join(parent, ".notaya-export-"));
  try {
    for (const [name, expected] of selected) {
      const target = join(temp, name);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(regularFile(base, name), target);
      if (digest(target) !== expected) throw Error("Changed during export: " + name);
    }
    ensureNew();
    renameSync(temp, dest);
  } finally {
    if (existsSync(temp)) rmSync(temp, { recursive: true, force: true });
  }
  return {
    dest,
    files: [...selected.keys()],
    approval: report.delivery?.approval ?? "pending",
    warnings: report.warnings,
  };
}
