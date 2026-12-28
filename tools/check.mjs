import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, relative, dirname, basename } from "node:path";
import { parse } from "yaml";
import assert from "node:assert/strict";
const root = resolve(process.argv[2] || ".");
const read = (f) => readFileSync(resolve(root, f), "utf8");

// 1. Portable Claude skill frontmatter checks
const rawSkill = read("SKILL.md");
const fmMatch = rawSkill.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
assert.ok(fmMatch, "SKILL.md must start with opening and closing --- YAML frontmatter delimiters");
const frontmatterRaw = fmMatch[1];
assert.ok(
  !/[<>]/.test(frontmatterRaw),
  "SKILL.md frontmatter must not contain angle brackets (< or >)",
);
const skill = parse(frontmatterRaw);
assert.ok(
  skill && typeof skill === "object" && !Array.isArray(skill),
  "SKILL.md frontmatter must be a YAML mapping",
);
assert.equal(typeof skill.name, "string", "SKILL.md name must be a string");
assert.match(skill.name, /^[a-z0-9-]+$/, "SKILL.md name must be kebab-case");
assert.ok(
  !/\b(claude|anthropic)\b/i.test(skill.name),
  "SKILL.md name must not use reserved words (claude, anthropic)",
);
const isPackaged = existsSync(resolve(root, "scripts/build-id"));
if (isPackaged) {
  assert.equal(
    basename(root),
    skill.name,
    `Packaged folder name (${basename(root)}) must match SKILL.md name (${skill.name})`,
  );
}
assert.equal(skill.name, "notaya");
assert.equal(typeof skill.description, "string", "SKILL.md description must be a string");
assert.ok(skill.description.trim().length > 0, "SKILL.md description must not be empty");
assert.ok(
  skill.description.length <= 1024,
  `SKILL.md description exceeds 1024 characters (${skill.description.length})`,
);
if (skill.compatibility !== undefined) {
  assert.equal(typeof skill.compatibility, "string", "SKILL.md compatibility must be a string");
  assert.ok(
    skill.compatibility.length <= 500,
    `SKILL.md compatibility exceeds 500 characters (${skill.compatibility.length})`,
  );
}
assert.equal(skill.metadata?.version, JSON.parse(read("package.json")).version);

// 2. Codex metadata checks (separate from portable skill checks)
const meta = parse(read("agents/openai.yaml")).interface;
assert.ok(meta.display_name && meta.short_description && meta.default_prompt.includes("$notaya"));
const broken = [];
function check(file) {
  const path = resolve(root, file);
  if (statSync(path).isDirectory()) {
    for (const child of readdirSync(path)) check(relative(root, resolve(path, child)));
  } else if (file.endsWith(".md")) {
    for (const [, target] of read(file).matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      if (/^\w+:/.test(target)) continue;
      const dest = resolve(dirname(path), target);
      if (relative(root, dest).startsWith("..") || !existsSync(dest)) {
        broken.push({ file, target });
      }
    }
    if (isPackaged) {
      const content = read(file);
      assert.ok(
        !/\bnpx tsx\b|\btsx scripts\//.test(content),
        file + " still references tsx in packaged distribution",
      );
    }
  }
}
for (const f of ["SKILL.md", "references", "evals", "README.md", "CONTRIBUTING.md"])
  if (existsSync(resolve(root, f))) check(f);
if (broken.length > 0) {
  for (const { file, target } of broken) {
    console.error(`${file} has broken link ${target}`);
  }
  process.exit(1);
}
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
