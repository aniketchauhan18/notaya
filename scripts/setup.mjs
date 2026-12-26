import { execFileSync } from "node:child_process";
if (+process.versions.node.split(".")[0] < 20) throw Error("Install Node 20 or newer");
const npm = (...args) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], { stdio: "inherit" });
npm("ci", "--include=dev");
await import("./environment/local-poppler.mjs");
npm("exec", "--offline", "--", "tsx", "scripts/environment/fetch-font.ts");
npm("run", "doctor", "--", "--require", "full", "--smoke");
