import type { Diagnostic } from "../research/study.js";

// Poppler's bbox-layout output gives physical coordinates in PDF points.
// Bounds concern extracted text only. Images, rules and paths need visual review.
export function inspectTypography(layout: string, fontReport: string) {
  const warnings: Diagnostic[] = [];
  const lengths: number[] = [];
  let pages = 0,
    lines = 0,
    minimumInset = Infinity;
  for (const [, width, height, body] of layout.matchAll(
    /<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g,
  )) {
    pages++;
    let edge = Infinity;
    for (const [, left, top, right, bottom, content] of body.matchAll(
      /<line xMin="(-?[\d.]+)" yMin="(-?[\d.]+)" xMax="(-?[\d.]+)" yMax="(-?[\d.]+)">([\s\S]*?)<\/line>/g,
    )) {
      lines++;
      edge = Math.min(edge, +left, +top, +width - +right, +height - +bottom);
      const words = Array.from(content.matchAll(/<word [^>]+>([^<]*)<\/word>/g), (m) =>
        m[1].replace(/&[^;]+;/g, "_"),
      );
      const line = words.join(" ").trim();
      if (/^\[\d+(?:\s*[,–-]\s*\d+)*\][.,]?$/.test(line))
        warnings.push({
          code: "ISOLATED_CITATION",
          path: String(pages),
          message: "Check citation " + line + " and tie it to the preceding word.",
        });
      // Use broad, word-rich lines as a proxy for prose. Ignore short final lines.
      if (+right - +left >= +width * 0.6 && words.length >= 7 && !line.includes("://"))
        lengths.push(Array.from(line).length);
    }
    minimumInset = Math.min(minimumInset, edge);
    if (edge < 14)
      warnings.push({
        code: "PAGE_EDGE",
        path: String(pages),
        message: "Text within 5 mm of the page edge. Check for clipping.",
      });
  }
  if (!pages || !lines) throw Error("Could not measure PDF text bounds");
  const rows = fontReport.trim().split(/\r?\n/).slice(2).filter(Boolean);
  const missing: string[] = [];
  const families = new Set<string>();
  for (const row of rows) {
    const family = row
      .trim()
      .split(/\s+/)[0]
      .replace(/^[A-Z]{6}\+/, "")
      .replace(/\d+.*$/, "");
    families.add(family);
    const flags = /\s(yes|no)\s+(?:yes|no)\s+(?:yes|no)\s+\d+\s+\d+\s*$/.exec(row);
    if (!flags) throw Error("Unrecognised pdffonts output");
    if (flags[1] === "no") missing.push(row.trim().split(/\s+/)[0]);
  }
  if (!rows.length) throw Error("No PDF font resources found");
  for (const name of missing)
    warnings.push({
      code: "FONT",
      path: name,
      message: "Font is not embedded. Check on another device.",
    });
  lengths.sort((a, b) => a - b);
  const median = lengths[Math.floor(lengths.length / 2)] ?? null;
  if (lengths.length >= 10 && median > 85)
    warnings.push({
      code: "MEASURE",
      path: "document",
      message: "Long prose lines. Review column width at reading size.",
    });
  return {
    warnings,
    metrics: {
      pages,
      minimumTextInsetMm: Math.round(((minimumInset * 25.4) / 72) * 10) / 10,
      medianFullLineCharacters: median,
      sampledLines: lengths.length,
      fonts: rows.length,
      families: [...families],
      embeddedFonts: rows.length - missing.length,
    },
  };
}
