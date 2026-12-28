import { profiles } from "./profiles.js";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString, PDFHexString } from "pdf-lib";
import type { Study } from "../research/study.js";

export type Finding = {
  code: string;
  severity: "error" | "review" | "unavailable";
  page: number;
  folio: string;
  object: string;
  actual: string | number;
  expected: string | number;
  unit: string;
  message: string;
  y: number;
  preview?: string;
};
type Word = { left: number; right: number; top: number; bottom: number; text: string };
type Line = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  text: string;
  words: Word[];
};
type Point = { page: number; folio: string; kind: string; id: string; x: number; y: number };
const pt = 72 / 25.4;
const scaled = (65536 * 72.27) / 72;
const mm = (value: number) => Math.round((value / pt) * 100) / 100;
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

export function checkLayout(
  xml: string,
  raw: string,
  study: Pick<Study, "figures" | "sections" | "exercises" | "profile">,
  ratios: Map<string, number>,
  generated = false,
) {
  const profile = study.profile ?? "book",
    paper = profiles[profile];
  const pages = textPages(xml),
    marks = positions(raw, pages),
    findings: Finding[] = [];
  const pick = (kind: string, id?: string) =>
    marks.filter((m) => m.kind === kind && (id === undefined || m.id === id));
  const roles = pick("page");
  const report = (
    code: string,
    p: Point,
    actual: string | number,
    expected: string | number,
    unit: string,
    message: string,
    severity: Finding["severity"] = "error",
  ) =>
    findings.push({
      code,
      page: p.page,
      folio: p.folio,
      object: p.id,
      actual,
      expected,
      unit,
      message,
      severity,
      y: p.y,
    });
  const summary: { page: number; role: string; folio: string; occupancy: number }[] = [];
  const fallback = { page: 1, folio: "", kind: "page", id: "document", x: 0, y: 0 };
  if (!roles.length) {
    report(
      "LAYOUT_UNAVAILABLE",
      fallback,
      "missing",
      "shipout positions",
      "",
      "Rebuild with the current Notaya style.",
      "unavailable",
    );
    return { findings, summary, marks, profile };
  }
  for (const s of study.sections)
    if (!pick("lesson", s.id).length)
      report(
        "LESSON_UNTRACKED",
        { ...fallback, id: s.id },
        "missing",
        "lesson marker",
        "",
        "Use the lesson or answerkey command.",
        "unavailable",
      );
  if (profile === "one-page" && pages.length !== 1)
    report("PAGE_BUDGET", fallback, pages.length, 1, "pages", "Shorten the revision sheet.");
  const toc = roles.filter((r) => r.id === "contents");
  const combined = pick("contents-list");
  const contentsEnd = Math.max(
    0,
    ...[...toc, ...combined, ...pick("contents-end")].map((m) => m.page),
  );
  const lessons = new Set(study.sections.map((s) => s.id));
  if (generated && ["book", "textbook", "print"].includes(profile)) {
    for (const m of pick("lesson").filter((m) => lessons.has(m.id))) {
      const earlier = marks.some(
        (p) =>
          p.page === m.page &&
          p.y < m.y &&
          ["lesson", "exercise", "answer-start", "image-left"].includes(p.kind),
      );
      if (earlier)
        report(
          "CHAPTER_BREAK",
          m,
          m.page,
          "fresh page",
          "page",
          "Start this lesson on a new page.",
        );
    }
  }
  if (!toc.length && !combined.length && profile !== "one-page")
    report(
      "CONTENTS",
      fallback,
      "absent",
      "dedicated contents",
      "",
      "Use the shared table of contents command.",
    );
  for (const [i, page] of pages.entries()) {
    const pageNo = i + 1,
      role = roles.find((m) => m.page === pageNo);
    if (!role) {
      report(
        "PAGE_UNTRACKED",
        { ...fallback, page: pageNo },
        "missing",
        "page marker",
        "",
        "Inspect the page role.",
        "unavailable",
      );
      continue;
    }
    const here = marks.filter((m) => m.page === pageNo);
    const body = page.lines.filter((l) => l.top > 16 * pt && l.bottom < page.height - 16 * pt);
    const intervals = body.map((l) => [l.top - 3, l.bottom + 3]);
    const insideFigures: number[][] = [];
    const insideBoxes: number[][] = [];
    for (const id of ["table", "box"]) {
      const starts = here.filter((m) => m.kind === "block-start" && m.id === id);
      const ends = here.filter((m) => m.kind === "block-end" && m.id === id);
      if (starts.length !== ends.length) {
        report(
          "BLOCK_SPLIT",
          starts[0] ?? ends[0],
          "split",
          "same page",
          "",
          "Inspect the block across the page break.",
          "review",
        );
        continue;
      }
      starts.forEach((m, j) => {
        const end = ends[j];
        intervals.push([m.y, end.y]);
        if (id === "box") insideBoxes.push([m.y, end.y]);
        if (m.y < 0 || end.y > page.height)
          report("CLIPPED_BLOCK", m, "outside page", "inside page", "", "Reduce block height.");
      });
    }
    for (const m of here.filter((m) => m.kind === "image-left")) {
      const right = pick("image-right", m.id)[0],
        start = pick("caption-start", m.id)[0],
        end = pick("caption-end", m.id)[0];
      if (!right || !start || !end || [right, start, end].some((v) => v.page !== pageNo)) {
        report(
          "DETACHED_CAPTION",
          m,
          "missing or split",
          "same page",
          "",
          "Keep image and caption inside one figure.",
        );
        continue;
      }
      const axis = (m.x + right.x) / 2;
      const top = m.y - (right.x - m.x) * (ratios.get(m.id) ?? 0);
      intervals.push([top, m.y]);
      insideFigures.push([top - 1, end.y + 1]);
      if (Math.abs(axis - (page.width + (paper.left - paper.right) * pt) / 2) > 1)
        report(
          "FIGURE_AXIS",
          m,
          mm(axis - (page.width + (paper.left - paper.right) * pt) / 2),
          0,
          "mm",
          "Centre the figure in the text column.",
        );
      if (top < 0 || m.x < 0 || right.x > page.width)
        report(
          "CLIPPED_FIGURE",
          m,
          "outside page",
          "inside page",
          "",
          "Reduce the figure width or height.",
        );
      const lines = page.lines.filter(
        (l) => (l.top + l.bottom) / 2 >= start.y - 0.5 && (l.top + l.bottom) / 2 <= end.y + 0.5,
      );
      if (!lines.length)
        report(
          "CAPTION_UNMEASURED",
          m,
          "no text",
          "caption lines",
          "",
          "Inspect the caption markers and text layer.",
          "unavailable",
        );
      for (const [index, line] of lines.entries()) {
        const delta = (line.left + line.right) / 2 - axis;
        if (Math.abs(delta) > 1)
          report(
            "CAPTION_AXIS",
            { ...m, y: line.top },
            mm(delta),
            0,
            "mm",
            "Centre caption line " +
              (index + 1) +
              " on the image. Check figure caption margins and justification.",
          );
      }
      if (lines.length && lines[0].top - m.y > 24)
        report(
          "CAPTION_GAP",
          m,
          mm(lines[0].top - m.y),
          "≤ 8.5",
          "mm",
          "Inspect excess space above the caption.",
          "review",
        );
      if (lines.length > 1 && lines.at(-1)!.text.split(" ").length === 1)
        report(
          "CAPTION_RUNT",
          m,
          "one word",
          "balanced lines",
          "",
          "Shorten the caption.",
          "review",
        );
    }
    const occupancy = occupied(intervals, paper.top * pt, page.height - paper.bottom * pt);
    summary.push({ page: pageNo, role: role.id, folio: role.folio, occupancy });
    if (
      role.id === "lesson" &&
      roles[i + 1]?.id === "lesson" &&
      occupancy < 60 &&
      !insideFigures.length &&
      !marks.some((m) => m.page === pageNo + 1 && m.kind === "lesson" && m.y < 110)
    )
      report(
        "SPARSE_PAGE",
        role,
        occupancy,
        "≥ 60",
        "%",
        "Review unnecessary page breaks before the next lesson page.",
        "review",
      );
    const headers = page.lines.filter((l) => l.top < 16 * pt).sort((a, b) => a.left - b.left);
    if (headers.some((h, j) => j > 0 && h.left < headers[j - 1].right))
      report("HEADER_OVERLAP", role, "overlap", "separate labels", "", "Shorten running titles.");
    if (
      role.id !== "opening" &&
      !page.lines.some((l) => l.bottom > page.height - 16 * pt && l.text === role.folio)
    )
      report("FOLIO", role, "missing", role.folio, "", "Check the visible footer.", "review");
    for (const m of here) {
      if (
        ["lesson", "heading", "exercise", "image-left"].includes(m.kind) &&
        role.id === "contents"
      )
        report("MIXED_CONTENTS", m, m.kind, "contents only", "", "Start lessons on a fresh page.");
      if (m.kind === "lesson" && lessons.has(m.id) && pageNo <= contentsEnd)
        report(
          "LESSON_ORDER",
          m,
          pageNo,
          "after contents",
          "page",
          "Move the lesson after the full contents list.",
        );
      if (["lesson", "heading", "filename"].includes(m.kind)) {
        const following = body.filter((l) => l.top > m.y - 2);
        if (!following.length && !insideFigures.some(([top]) => top > m.y))
          report(
            "DETACHED_HEADING",
            m,
            0,
            "following content",
            "lines",
            "Keep the heading or filename with its content.",
          );
        else if (
          following.length === 1 &&
          !(m.id === "hints" && /[.!?]$/.test(following[0].text.trim()))
        )
          report(
            "SHORT_OPENING",
            m,
            1,
            2,
            "lines",
            "Check the page break after this heading.",
            "review",
          );
      }
      if (
        Math.abs(m.x - paper.left * pt) > 2 ||
        m.kind !== "paragraph" ||
        !["lesson", "answers", "opening"].includes(role.id) ||
        insideFigures.some(([top, end]) => m.y >= top && m.y <= end) ||
        insideBoxes.some(([top, end]) => m.y >= top - 2 && m.y <= end + 2)
      )
        continue;
      if (here.some((other) => other.kind === "exercise" && Math.abs(other.y - m.y) < 1)) continue;
      const line = body
        .filter((l) => Math.abs(l.bottom - m.y) < 5)
        .sort((x, y) => Math.abs(x.bottom - m.y) - Math.abs(y.bottom - m.y))[0];
      if (!line || line.text.length < 25 || line.right < page.width * 0.7) continue;
      if (/^(Listing|Figure|Table) \d+\./.test(line.text.trim())) continue; // centred captions are not prose
      const offset = line.left - paper.left * pt;
      if (offset > 2)
        report(
          "PARAGRAPH_INDENT",
          m,
          mm(offset),
          0,
          "mm",
          "Remove first-line indentation in ordinary prose.",
        );
    }
  }
  for (const f of study.figures)
    if (pick("image-left", f.id).length !== 1)
      report(
        "FIGURE_UNTRACKED",
        { ...fallback, id: f.id },
        pick("image-left", f.id).length,
        1,
        "figure",
        "Use studyfigure with this ID once.",
        "unavailable",
      );
  for (const e of study.exercises.filter((e) => e.kind === "independent")) {
    const q = pick("exercise", e.id)[0],
      answer = pick("exercise", e.answer)[0];
    if (!q || !answer)
      report(
        "EXERCISE_UNTRACKED",
        { ...fallback, id: e.id },
        "missing",
        "question and answer",
        "",
        "Use the shared practice and task commands.",
        "unavailable",
      );
    if (q && answer && answer.page <= q.page)
      report(
        "EARLY_ANSWER",
        answer,
        answer.page,
        "> " + q.page,
        "page",
        "Move the solution to a later page.",
      );
  }
  for (const e of study.exercises.filter((e) => e.kind === "worked")) {
    const q = pick("exercise", e.id)[0],
      answer = pick("exercise", e.answer)[0];
    if (q && answer && answer.page > q.page) {
      const promptLines = (pages[q.page - 1]?.lines ?? []).filter(
        (l) => l.top > q.y - 2 && l.bottom < (pages[q.page - 1]?.height ?? 0) - 16 * pt,
      );
      if (promptLines.length <= 3)
        report(
          "STRANDED_WORKED",
          q,
          q.page,
          answer.page,
          "page",
          "Keep a short worked prompt with the start of its solution.",
          "review",
        );
    }
  }
  return { findings, summary, marks, profile };
}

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
