import { buildExample } from "../verification/guide.js";
const [source, out] = process.argv.slice(2);
if (!source || !out) {
  console.error("Usage: build:example <source> <fresh-directory>");
  process.exit(2);
}
try {
  console.log(JSON.stringify(buildExample(source, out)));
} catch (e) {
  console.error(String(e));
  process.exitCode = 1;
}
