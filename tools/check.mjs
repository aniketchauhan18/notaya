import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, relative, dirname } from "node:path";
import { parse } from "yaml";
import assert from "node:assert/strict";
const root = resolve(process.argv[2] || ".");
const read = (f) => readFileSync(resolve(root, f), "utf8");
const skill = parse(read("SKILL.md").split(/^---\s*$/m)[1]);
const meta = parse(read("agents/openai.yaml")).interface;
assert.equal(skill.name, "notaya");
assert.ok(
  skill.description.trim() &&
    meta.display_name &&
    meta.short_description &&
    meta.default_prompt.includes("$notaya"),
);
assert.equal(skill.metadata.version, JSON.parse(read("package.json")).version);
function check(file) {
  const path = resolve(root, file);
  if (statSync(path).isDirectory()) {
    for (const child of readdirSync(path)) check(relative(root, resolve(path, child)));
  } else if (file.endsWith(".md")) {
    for (const [, target] of read(file).matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      if (/^\w+:/.test(target)) continue;
      const dest = resolve(dirname(path), target);
      assert.ok(
        !relative(root, dest).startsWith("..") && existsSync(dest),
        file + " has broken link " + target,
      );
    }
  }
}
for (const f of ["SKILL.md", "references", "evals", "README.md", "CONTRIBUTING.md"])
  if (existsSync(resolve(root, f))) check(f);
const { document: p, diagrams: d } = JSON.parse(read("assets/config/defaults.json"));
const style = read("assets/latex/notaya.sty");
assert.ok(
  style.includes(
    "inner=" + p.left + "mm,outer=" + p.right + "mm,top=" + p.top + "mm,bottom=" + p.bottom + "mm",
  ) && style.includes("fontsize=" + p.size + "pt"),
  "Style and configuration disagree",
);
assert.equal(d.font, "Caveat");
console.log("Skill metadata, local links and defaults verified in " + root);
