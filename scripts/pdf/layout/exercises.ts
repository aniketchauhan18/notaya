import type { Study } from "../../research/study.js";
import { textPages, positions, pt, type Word, type Point } from "./measurements.js";
export type ExerciseSegment = {
  kind: "prose" | "code";
  text: string;
  wrapped?: boolean;
  ambiguous?: boolean;
};

export type ExerciseSpan = {
  id: string;
  field: "prompt" | "solution";
  page: number;
  text: string;
  segments: ExerciseSegment[];
  ambiguous: boolean;
};

export function exerciseBlocks(
  xml: string,
  raw: string,
  exercises: Study["exercises"],
): ExerciseSpan[] {
  const pages = textPages(xml);
  const marks = raw.trim() ? positions(raw, pages) : [];
  type PageWord = Word & { page: number };
  const afterPoint = (w: PageWord, ptMark: Point) =>
    w.page > ptMark.page ||
    (w.page === ptMark.page &&
      !(w.bottom < ptMark.y - 4) &&
      (!(ptMark.y >= w.top - 2 && ptMark.y <= w.bottom + 4) ||
        (w.left + w.right) / 2 >= ptMark.x - 1));
  const beforePoint = (w: PageWord, ptMark: Point) =>
    w.page < ptMark.page ||
    (w.page === ptMark.page &&
      !(w.top > ptMark.y + 4) &&
      (!(ptMark.y >= w.top - 2 && ptMark.y <= w.bottom + 4) ||
        (w.left + w.right) / 2 <= ptMark.x + 1));

  const span = (startKind: string, endKind: string, markerId: string) => {
    const starts = marks.filter((m) => m.kind === startKind && m.id === markerId);
    const ends = marks.filter((m) => m.kind === endKind && m.id === markerId);
    if (starts.length !== 1 || ends.length !== 1 || starts[0].page > ends[0].page)
      return { page: starts[0]?.page ?? 1, text: "", segments: [], ambiguous: true };
    const start = starts[0],
      end = ends[0];
    const words: PageWord[] = [];
    for (let p = start.page; p <= end.page; p++) {
      const page = pages[p - 1];
      if (!page) return { page: start.page, text: "", segments: [], ambiguous: true };
      const bodyWords = page.lines
        .filter((l) => l.top > 16 * pt && l.bottom < page.height - 16 * pt)
        .flatMap((l) => l.words);
      for (const w of bodyWords) {
        const pw: PageWord = { ...w, page: p };
        if (afterPoint(pw, start) && beforePoint(pw, end)) words.push(pw);
      }
    }

    const codeStarts = marks.filter((m) => m.kind === "code-start" && m.id === markerId);
    const codeEnds = marks.filter((m) => m.kind === "code-end" && m.id === markerId);
    if (codeStarts.length !== codeEnds.length)
      return {
        page: start.page,
        text: words.map((w) => w.text).join(" "),
        segments: [{ kind: "prose" as const, text: words.map((w) => w.text).join(" ") }],
        ambiguous: true,
      };

    if (!codeStarts.length) {
      const text = words.map((w) => w.text).join(" ");
      return {
        page: start.page,
        text,
        segments: text ? [{ kind: "prose" as const, text }] : [],
        ambiguous: false,
      };
    }

    const multiWidths = words
      .filter((w) => w.text.length >= 2)
      .map((w) => (w.right - w.left) / w.text.length)
      .sort((a, b) => a - b);
    const docCharWidth = multiWidths.length ? multiWidths[Math.floor(multiWidths.length / 2)] : 0;

    const segments: ExerciseSegment[] = [];
    let cursor = 0;
    for (let k = 0; k < codeStarts.length; k++) {
      const cStart = codeStarts[k],
        cEnd = codeEnds[k];
      if (cStart.page > cEnd.page) {
        segments.push({ kind: "code", text: "", ambiguous: true });
        continue;
      }
      const proseBefore: PageWord[] = [];
      while (cursor < words.length && !afterPoint(words[cursor], cStart)) {
        proseBefore.push(words[cursor]);
        cursor++;
      }
      if (proseBefore.length)
        segments.push({ kind: "prose", text: proseBefore.map((w) => w.text).join(" ") });

      const cWords: PageWord[] = [];
      while (cursor < words.length && beforePoint(words[cursor], cEnd)) {
        cWords.push(words[cursor]);
        cursor++;
      }
      // Poppler can merge adjacent prose punctuation into the last code word.
      // Count monospaced cells up to the marker so punctuation inside code survives.
      const codeSpaces = marks.filter((m) => m.kind === "code-space" && m.id === markerId);
      const exactSpace = codeSpaces[k]?.x ?? 0;
      let trailingPunct = "";
      const lastWord = cWords.at(-1);
      if (
        lastWord &&
        lastWord.page === cEnd.page &&
        cEnd.y >= lastWord.top - 2 &&
        cEnd.y <= lastWord.bottom + 4 &&
        lastWord.right > cEnd.x + 1
      ) {
        const chars = Array.from(lastWord.text);
        const cells = (cEnd.x - lastWord.left) / exactSpace;
        const count = Math.round(cells);
        if (!exactSpace || count < 1 || count >= chars.length || Math.abs(cells - count) > 0.25) {
          segments.push({ kind: "code", text: lastWord.text, ambiguous: true });
          continue;
        }
        cWords[cWords.length - 1] = {
          ...lastWord,
          text: chars.slice(0, count).join(""),
          right: cEnd.x,
        };
        trailingPunct = chars.slice(count).join("");
      }

      const ratios = cWords
        .filter((w) => w.text.length >= 2)
        .map((w) => (w.right - w.left) / w.text.length)
        .sort((a, b) => a - b);
      const charWidth =
        exactSpace > 0
          ? exactSpace
          : ratios.length
            ? ratios[Math.floor(ratios.length / 2)]
            : cWords.length <= 1 && docCharWidth > 0
              ? docCharWidth
              : 0;

      if (!charWidth) {
        segments.push({ kind: "code", text: cWords.map((w) => w.text).join(" "), ambiguous: true });
        continue;
      }

      let wrapped = false;
      let codeText = "";
      if (!cWords.length) {
        const spaces = Math.max(0, Math.round((cEnd.x - cStart.x) / charWidth));
        codeText = " ".repeat(spaces);
      } else {
        const first = cWords[0];
        const lead =
          first.page === cStart.page && cStart.y >= first.top - 2 && cStart.y <= first.bottom + 4
            ? Math.max(0, Math.round((first.left - cStart.x) / charWidth))
            : 0;
        codeText = " ".repeat(lead) + first.text;
        for (let i = 1; i < cWords.length; i++) {
          const prev = cWords[i - 1],
            curr = cWords[i];
          if (curr.page === prev.page && curr.top <= prev.bottom - 2) {
            const spaces = Math.max(1, Math.round((curr.left - prev.right) / charWidth));
            codeText += " ".repeat(spaces) + curr.text;
          } else {
            wrapped = true;
            codeText += " " + curr.text;
          }
        }
        const last = cWords[cWords.length - 1];
        const trail =
          last.page === cEnd.page && cEnd.y >= last.top - 2 && cEnd.y <= last.bottom + 4
            ? Math.max(0, Math.round((cEnd.x - last.right) / charWidth))
            : 0;
        codeText += " ".repeat(trail);
      }
      segments.push({ kind: "code", text: codeText, wrapped, ambiguous: false });
      if (trailingPunct) segments.push({ kind: "prose", text: trailingPunct });
    }
    if (cursor < words.length) {
      segments.push({
        kind: "prose",
        text: words
          .slice(cursor)
          .map((w) => w.text)
          .join(" "),
      });
    }

    return {
      page: start.page,
      text: segments.map((s) => s.text).join(" "),
      segments,
      ambiguous: segments.some((s) => s.ambiguous),
    };
  };
  const spans: ExerciseSpan[] = [];
  for (const e of exercises) {
    spans.push({ id: e.id, field: "prompt", ...span("prompt-start", "prompt-end", e.id) });
    spans.push({ id: e.id, field: "solution", ...span("answer-start", "answer-end", e.answer) });
  }
  return spans;
}
