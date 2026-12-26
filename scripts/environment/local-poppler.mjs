// Extract signed-distribution candidates locally without changing the host.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve, basename } from "node:path";
const tools = ["pdftotext", "pdftoppm", "pdffonts", "pdfinfo"];
const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8" });
if (
  process.platform === "linux" &&
  process.arch === "x64" &&
  spawnSync("which", ["apt-cache"]).status === 0 &&
  tools.some((t) => spawnSync(t, ["-v"]).status !== 0)
) {
  const dir = resolve("node_modules/.notaya-poppler");
  mkdirSync(dir, { recursive: true });
  try {
    const depends = run("apt-cache", "depends", "poppler-utils").match(
      /Depends: (libpoppler\d+\w*)\b/,
    );
    if (!depends) throw Error("Cannot identify the Poppler library package");
    for (const pkg of ["poppler-utils", depends[1]]) {
      const info = run("apt-cache", "--no-all-versions", "show", pkg);
      const file = info.match(/^Filename: (.+)$/m)?.[1];
      const hash = info.match(/^SHA256: ([a-f0-9]{64})$/m)?.[1];
      if (!file || !hash) throw Error("No verified APT candidate for " + pkg);
      const path = join(dir, basename(file));
      if (process.env.NOTAYA_DEB_CACHE) {
        const bytes = readFileSync(join(process.env.NOTAYA_DEB_CACHE, basename(file)));
        writeFileSync(path, bytes);
      } else execFileSync("apt-get", ["download", pkg], { cwd: dir, timeout: 60000 });
      if (createHash("sha256").update(readFileSync(path)).digest("hex") !== hash)
        throw Error("Checksum mismatch for " + pkg);
      run("dpkg-deb", "--extract", path, dir);
    }
    for (const tool of tools) {
      const bin = resolve("node_modules/.bin", tool);
      if (!existsSync(bin))
        writeFileSync(
          bin,
          '#!/bin/sh\nroot="$(dirname "$0")/../.notaya-poppler/usr"\nexport LD_LIBRARY_PATH="$root/lib/x86_64-linux-gnu:${LD_LIBRARY_PATH:-}"\nexec "$root/bin/' +
            tool +
            '" "$@"\n',
          { mode: 0o755, flag: "wx" },
        );
    }
  } catch (e) {
    console.warn(
      "Local Poppler setup failed. Install poppler-utils using your OS package manager.",
      String(e),
    );
  }
}
