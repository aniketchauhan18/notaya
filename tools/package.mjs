import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
const dest = "dist/notaya";
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const write = (file, text) => {
  const target = join(dest, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
};
if (existsSync(dest)) {
  if (!existsSync(join(dest, "scripts/build-id")))
    throw Error("Refusing to replace an unknown directory at " + dest);
  rmSync(dest, { recursive: true });
}
const files = execFileSync("git", ["ls-files", "-c", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter((f) => f && existsSync(f));
const entries = files.filter((f) => f.startsWith("scripts/") && f.endsWith(".ts"));
const result = await build({
  entryPoints: entries,
  outbase: "scripts",
  outdir: dest + "/scripts",
  platform: "node",
  target: "node20",
  format: "esm",
  bundle: true,
  splitting: true,
  packages: "external",
  chunkNames: "chunks/[hash]",
  write: false,
});
const hash = createHash("sha256");
for (const f of result.outputFiles) {
  const path = f.path.replace(/notaya\.js$/, "notaya.mjs");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, f.contents);
  hash.update(f.contents);
}
write("scripts/build-id", hash.digest("hex"));
const runtime = (text) =>
  text
    .replaceAll('npx tsx "$SKILL_ROOT/scripts/', 'node "$SKILL_ROOT/scripts/')
    .replaceAll("npx tsx $SKILL_ROOT/scripts/", "node $SKILL_ROOT/scripts/")
    .replaceAll("npx tsx scripts/", "node scripts/")
    .replaceAll("tsx scripts/", "node scripts/")
    .replace(/(scripts\/[\w/-]+)\.ts\b/g, "$1.js")
    .replaceAll("scripts/notaya.js", "scripts/notaya.mjs")
    .replace(
      /npm --prefix "\$SKILL_ROOT" run notaya -- /g,
      'node "$SKILL_ROOT/scripts/notaya.mjs" ',
    )
    .replace(
      /npm --prefix "\$SKILL_ROOT" run build -- /g,
      'node "$SKILL_ROOT/scripts/pdf/build-pdf.js" ',
    )
    .replace(/npm run build -- /g, 'node "$SKILL_ROOT/scripts/pdf/build-pdf.js" ')
    .replace(/npm run doctor\b/g, 'node "$SKILL_ROOT/scripts/environment/doctor.js"');
for (const f of files) {
  if (
    !/^(SKILL\.md$|LICENSE$|agents\/openai\.yaml$|references\/.*\.md$|assets\/(config|latex|templates)\/.*\.(json|tex|sty|yaml)$|examples\/learning\/.*\.(json|tex|yaml|txt)$|examples\/diagrams\/loan.yaml$|examples\/diagrams\/architecture\/cache.spec.json$|scripts\/environment\/local-poppler.mjs$)/.test(
      f,
    )
  )
    continue;
  write(f, f.endsWith(".md") ? runtime(readFileSync(f, "utf8")) : readFileSync(f));
}
// Validate the pinned font (fetch once on a clean checkout) before distributing it.
if (existsSync("assets/fonts/Caveat.ttf"))
  write("assets/fonts/Caveat.ttf", readFileSync("assets/fonts/Caveat.ttf"));
execFileSync(process.execPath, [join(dest, "scripts/environment/fetch-font.js")], {
  stdio: "inherit",
});
write("assets/fonts/OFL.txt", readFileSync("assets/fonts/OFL.txt"));
const pkg = read("package.json"),
  lock = read("package-lock.json");
delete pkg.devDependencies;
delete lock.packages[""].devDependencies;
for (const [name, entry] of Object.entries(lock.packages))
  if (entry.dev) delete lock.packages[name];
pkg.private = true;
pkg.scripts = Object.fromEntries(
  Object.entries(pkg.scripts)
    .filter(([, cmd]) => cmd.startsWith("tsx scripts/"))
    .map(([key, cmd]) => [key, runtime(cmd)]),
);
pkg.scripts.setup = "node scripts/setup.mjs";
write(
  "scripts/setup.mjs",
  readFileSync("scripts/setup.mjs", "utf8")
    .replace("--include=dev", "--omit=dev")
    .replace(/npm\("exec".*;/, 'await import("./environment/fetch-font.js");'),
);
write("package.json", JSON.stringify(pkg, null, 2) + "\n");
write("package-lock.json", JSON.stringify(lock, null, 2) + "\n");
execFileSync(process.execPath, ["tools/check.mjs", dest], { stdio: "inherit" });
const archive = "dist/notaya.zip";
if (existsSync(archive)) rmSync(archive);
execFileSync("zip", ["-rq", "notaya.zip", "notaya"], { cwd: "dist", stdio: "inherit" });
console.log("Packaged Claude-compatible archive at " + archive);
