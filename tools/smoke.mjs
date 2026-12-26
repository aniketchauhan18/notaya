import { mkdtempSync, mkdirSync, cpSync, rmSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, delimiter } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const base = mkdtempSync(join(tmpdir(), "notaya-smoke-"));
const root = join(base, "installed skill"),
  cwd = join(base, "other workspace");
try {
  mkdirSync(cwd);
  cpSync(resolve("dist/notaya"), root, { recursive: true });
  const env = {
    ...process.env,
    NOTAYA_CACHE_DIR: join(base, "cache"),
    PATH: process.env.PATH.split(delimiter)
      .filter((d) => !d.includes("node_modules"))
      .join(delimiter),
  };
  const node = (args, where = cwd) =>
    execFileSync(process.execPath, args, { cwd: where, env, stdio: "inherit" });
  node([process.env.npm_execpath, "run", "setup"], root);
  assert.ok(!existsSync(join(root, "node_modules/tsx")));
  const cli = join(root, "scripts/notaya.mjs");
  node([cli, "init", "draft"]);
  assert.ok(existsSync(join(cwd, "draft/guide.yaml")));
  node([cli, "diagrams", join(root, "examples/diagrams/loan.yaml"), "diagram"]);
  assert.ok(existsSync(join(cwd, "diagram/figure-1.png")));
  cpSync(join(root, "examples/learning/cache"), join(cwd, "lesson"), { recursive: true });
  node([cli, "generate", "lesson", "output"]);
  assert.equal(
    JSON.parse(readFileSync(join(cwd, "output/verification.json"), "utf8")).status,
    "passed",
  );
  assert.ok(existsSync(join(cwd, "output/main.pdf")));
  assert.ok(!existsSync(join(root, "build")));
  console.log("Verified production-only installation in a separate workspace.");
} finally {
  rmSync(base, { recursive: true, force: true });
}
