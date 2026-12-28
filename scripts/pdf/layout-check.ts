import { profiles } from "./profiles.js";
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
import { textPages, positions, occupied, mm, pt, type Point } from "./layout/measurements.js";
export { textPages, positions, occupied } from "./layout/measurements.js";
export * from "./layout/navigation.js";
export * from "./layout/exercises.js";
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
