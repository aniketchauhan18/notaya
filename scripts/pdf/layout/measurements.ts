export type Word = { left: number; right: number; top: number; bottom: number; text: string };
type Line = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  text: string;
  words: Word[];
};
export type Point = { page: number; folio: string; kind: string; id: string; x: number; y: number };
export const pt = 72 / 25.4;
const scaled = (65536 * 72.27) / 72;
export const mm = (value: number) => Math.round((value / pt) * 100) / 100;
const decodeXml = (s: string) =>
  s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

export function textPages(xml: string) {
  return Array.from(
    xml.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g),
    ([, w, h, body]) => ({
      width: +w,
      height: +h,
      lines: Array.from(
        body.matchAll(
          /<line xMin="(-?[\d.]+)" yMin="(-?[\d.]+)" xMax="(-?[\d.]+)" yMax="(-?[\d.]+)">([\s\S]*?)<\/line>/g,
        ),
        ([, l, t, r, b, rawWords]): Line => {
          const words = Array.from(
            rawWords.matchAll(
              /<word xMin="(-?[\d.]+)" yMin="(-?[\d.]+)" xMax="(-?[\d.]+)" yMax="(-?[\d.]+)">([^<]*)<\/word>/g,
            ),
            ([, wl, wt, wr, wb, text]): Word => ({
              left: +wl,
              right: +wr,
              top: +wt,
              bottom: +wb,
              text: decodeXml(text),
            }),
          );
          return {
            left: +l,
            right: +r,
            top: +t,
            bottom: +b,
            text: words
              .map((w) => w.text)
              .join(" ")
              .trim(),
            words,
          };
        },
      ),
    }),
  );
}

// Each line is written during shipout. pdfTeX uses the lower left as its origin.
export function positions(raw: string, pages: ReturnType<typeof textPages>) {
  return raw
    .split(/\r?\n/)
    .filter(Boolean)
    .map((row) => {
      const [n, folio, kind, id, x, y] = row.split("|");
      const page = pages[+n - 1];
      if (!page || !id || !Number.isFinite(+x) || !Number.isFinite(+y))
        throw Error("Invalid layout marker: " + row);
      return { page: +n, folio, kind, id, x: +x / scaled, y: page.height - +y / scaled };
    });
}

export function occupied(intervals: number[][], top: number, bottom: number) {
  let end = top,
    total = 0;
  for (const [start, stop] of intervals.sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, Math.min(bottom, stop) - Math.max(end, start));
    end = Math.max(end, stop);
  }
  return Math.round((100 * total) / (bottom - top));
}
