import { PNG } from "pngjs";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, basename } from "node:path";
import type { Finding } from "./layout-check.js";
export function previews(dir: string, findings: Finding[]) {
  const files = readdirSync(dir)
    .filter((x) => /^page-\d+\.png$/.test(x))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const tiles: string[] = [];
  const html = files.map((name, i) => {
    const page = PNG.sync.read(readFileSync(join(dir, name)));
    const { width, height } = page;
    const thumb = new PNG({ width: 150, height: 210 });
    for (let y = 0; y < 210; y++)
      for (let x = 0; x < 150; x++) {
        const offset = 4 * (Math.floor((y * height) / 210) * width + Math.floor((x * width) / 150));
        thumb.data.writeUInt32BE(page.data.readUInt32BE(offset), 4 * (y * 150 + x));
      }
    tiles.push(thumb.data.toString("base64"));
    const issues = findings.filter((f) => f.page === i + 1);
    for (const [j, f] of issues.entries()) {
      const h = Math.min(240, height),
        top = Math.max(0, Math.min(height - h, Math.round((f.y * height) / 842) - 100));
      const crop = new PNG({ width, height: h });
      PNG.bitblt(page, crop, 0, top, width, h, 0, 0);
      const row = Math.min(h - 1, Math.max(0, Math.round((f.y * height) / 842) - top));
      for (let x = 0; x < 24; x++) crop.data.writeUInt32BE(0xd63425ff, 4 * (width * row + x));
      const file = "issue-" + (i + 1) + "-" + j + ".png";
      writeFileSync(join(dir, file), PNG.sync.write(crop));
      f.preview = basename(dir) + "/" + file;
    }
    return (
      '<figure><a href="' +
      name +
      '"><img width="235" src="' +
      name +
      '"></a><figcaption>Page ' +
      (i + 1) +
      " " +
      issues.map((f) => '<a href="' + basename(f.preview!) + '">' + f.code + "</a>").join(" ") +
      "</figcaption></figure>"
    );
  });
  writeFileSync(
    join(dir, "index.html"),
    '<!doctype html><meta charset="utf-8"><title>Page review</title><style>body{background:#eee;font:16px system-ui}figure{display:inline-block;vertical-align:top;margin:12px}figcaption{max-width:235px}a{color:#963520}</style>' +
      html.join(""),
  );
  return { index: basename(dir) + "/index.html", tiles };
}
