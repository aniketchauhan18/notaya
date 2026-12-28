import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, cpSync, rmSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

function runCheck(dir: string) {
  return spawnSync(process.execPath, ["tools/check.mjs", dir], { encoding: "utf8" });
}

function copyFixture(t: { after: (fn: () => void) => void }, folderName = "notaya") {
  const base = mkdtempSync(join(tmpdir(), "check-skill-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const dir = join(base, folderName);
  cpSync(".", dir, {
    recursive: true,
    filter: (p) =>
      !p.includes("node_modules") &&
      !p.includes(".git") &&
      !p.includes("dist") &&
      !p.includes("build"),
  });
  return dir;
}

test("check.mjs rejects angle brackets in description", (t) => {
  const dir = copyFixture(t);
  const skillPath = join(dir, "SKILL.md");
  writeFileSync(
    skillPath,
    readFileSync(skillPath, "utf8").replace(/description: .*/, 'description: "Bad <tag>"'),
  );
  const res = runCheck(dir);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /angle brackets/);
});

test("check.mjs rejects overlong description", (t) => {
  const dir = copyFixture(t);
  const skillPath = join(dir, "SKILL.md");
  writeFileSync(
    skillPath,
    readFileSync(skillPath, "utf8").replace(
      /description: .*/,
      `description: "${"a".repeat(1025)}"`,
    ),
  );
  const res = runCheck(dir);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /1024/);
});

test("check.mjs rejects malformed frontmatter", (t) => {
  const dir = copyFixture(t);
  const skillPath = join(dir, "SKILL.md");
  writeFileSync(skillPath, "# No frontmatter\n");
  const res = runCheck(dir);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /frontmatter/);
});

test("check.mjs rejects mismatched folder name in packaged distribution", (t) => {
  const dir = copyFixture(t, "wrong-folder");
  mkdirSync(join(dir, "scripts"), { recursive: true });
  writeFileSync(join(dir, "scripts/build-id"), "deadbeef");
  const res = runCheck(dir);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /Packaged folder name/);
});

test("check.mjs rejects missing reference link", (t) => {
  const dir = copyFixture(t);
  const skillPath = join(dir, "SKILL.md");
  writeFileSync(
    skillPath,
    readFileSync(skillPath, "utf8") + "\n[missing](references/does-not-exist.md)\n",
  );
  const res = runCheck(dir);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /broken link/);
});
