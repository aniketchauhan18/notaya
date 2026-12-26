import { createHash } from "node:crypto";
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
const dest = fileURLToPath(new URL("../assets/fonts/Caveat.ttf", import.meta.url));
const cached = existsSync(dest);
const url =
  "https://raw.githubusercontent.com/google/fonts/82823f5bc3fb17ba48b58c0b66dadfe4bb546fa9/ofl/caveat/Caveat%5Bwght%5D.ttf";
const bytes = cached ? readFileSync(dest) : Buffer.from(await (await fetch(url)).arrayBuffer());
if (
  createHash("sha256").update(bytes).digest("hex") !==
  "0bdb6b660482d31531b3945849fba5916b3ef8695da7024a9e6b9ee3c4157988"
)
  throw Error("Caveat checksum mismatch. Check the cached file or network response.");
if (!cached) {
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, bytes);
}
console.log(JSON.stringify({ cached, dest }));
