import { profiles } from "../profiles.js";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString, PDFHexString } from "pdf-lib";
import type { checkLayout } from "../layout-check.js";
import { pt } from "./measurements.js";
export async function navigation(pdf: Buffer, toc: string, result: ReturnType<typeof checkLayout>) {
  const doc = await PDFDocument.load(pdf);
  const pages = doc.getPages();
  const targets = new Map<string, number>();
  const key = PDFName.of;
  const decode = (v: unknown) =>
    v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : "";
  function walk(tree: PDFDict) {
    const kids = tree.lookup(key("Kids"));
    if (kids instanceof PDFArray)
      for (let i = 0; i < kids.size(); i++) walk(kids.lookup(i, PDFDict));
    const names = tree.lookup(key("Names"));
    if (names instanceof PDFArray)
      for (let i = 0; i < names.size(); i += 2) {
        const dest = names.lookup(i + 1);
        const a = dest instanceof PDFDict ? dest.lookup(key("D")) : dest;
        if (a instanceof PDFArray)
          targets.set(decode(names.lookup(i)), pages.findIndex((p) => p.ref === a.get(0)) + 1);
      }
  }
  const names = doc.catalog.lookup(key("Names"));
  const tree = names instanceof PDFDict && names.lookup(key("Dests"));
  if (tree instanceof PDFDict) walk(tree);
  const links: string[] = [];
  const start = result.marks.find((m) => m.kind === "contents-list")?.page;
  const end = result.marks.find((m) => m.kind === "contents-end")?.page ?? start;
  for (const [i, page] of pages.entries()) {
    const p = result.summary[i];
    if (!p) continue;
    const box = page.getCropBox();
    if (
      page.getRotation().angle ||
      box.x ||
      box.y ||
      Math.abs(box.width - profiles[result.profile].width * pt) > 1 ||
      Math.abs(box.height - profiles[result.profile].height * pt) > 1
    )
      result.findings.push({
        code: "PROFILE",
        severity: "unavailable",
        page: i + 1,
        folio: p.folio,
        object: "geometry",
        actual: "nonstandard",
        expected: result.profile,
        unit: "",
        message: "Review page geometry manually.",
        y: 0,
      });
    const inCombined = start !== undefined && end !== undefined && i + 1 >= start && i + 1 <= end;
    if (p.role !== "contents" && !inCombined) continue;
    const ann = page.node.Annots();
    if (ann)
      for (let j = 0; j < ann.size(); j++) {
        const action = ann.lookup(j, PDFDict).lookup(key("A"));
        if (action instanceof PDFDict) {
          const id = decode(action.lookup(key("D")));
          if (id && links.at(-1) !== id) links.push(id);
        }
      }
  }
  const entries = [...toc.matchAll(/^\\contentsline .*\{([^{}]+)\}\{([^{}]+)\}%?\s*$/gm)];
  const seen = new Set<string>();
  for (const [i, [, folio, id]] of entries.entries()) {
    const dest = targets.get(id);
    if (!dest || seen.has(id) || links[i] !== id || result.summary[dest - 1]?.folio !== folio) {
      const p =
        result.summary.find((p) => p.role === "contents") ??
        result.summary[result.marks.find((m) => m.kind === "contents-list")!.page - 1];
      result.findings.push({
        code: "CONTENTS_LINK",
        severity: "error",
        object: id,
        actual: links[i] ?? "missing",
        expected: id + " on " + folio,
        page: p?.page ?? 1,
        folio: p?.folio ?? "",
        unit: "",
        message: "Rebuild contents and check unique hyperlink destinations.",
        y: 0,
      });
    }
    seen.add(id);
  }
  if (!entries.length && result.summary.length && result.profile !== "one-page")
    result.findings.push({
      code: "NO_LINKS",
      severity: "unavailable",
      object: "contents",
      page: 1,
      folio: "",
      actual: 0,
      expected: "entries",
      unit: "",
      message: "No readable contents entries.",
      y: 0,
    });
}
