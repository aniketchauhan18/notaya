// CLI: download the Caveat handwriting font into assets/fonts if missing.
// The font binary is not committed to git; this script restores it.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "fonts");
const dest = join(dir, "Caveat.ttf");
if (existsSync(dest)) {
  console.log(JSON.stringify({ ok: true, cached: true, dest }));
  process.exit(0);
}
const url = "https://github.com/google/fonts/raw/main/ofl/caveat/Caveat%5Bwght%5D.ttf";
const res = await fetch(url);
if (!res.ok) {
  console.error(`font download failed: ${res.status} ${url}`);
  process.exit(1);
}
mkdirSync(dir, { recursive: true });
writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
console.log(JSON.stringify({ ok: true, cached: false, dest }));
