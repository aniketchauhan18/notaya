import { verifyGuide } from "./guide.js";
const [path, pdf] = process.argv.slice(2);
if (!path || !pdf) {
  console.error("Usage: verify:guide <study.json> <main.pdf>");
  process.exit(2);
}
try {
  const result = await verifyGuide(path, pdf);
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "passed") process.exitCode = 1;
} catch (e) {
  console.error(String(e));
  process.exitCode = 2;
}
