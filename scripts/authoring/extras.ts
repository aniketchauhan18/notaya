import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { type Study } from "../research/study.js";
import { buildPdf } from "../pdf/build-pdf.js";
import { escapeTex } from "./author.js";
const csv = (s: string) => '"' + s.replace(/^\s*[=+\-@]/, "'$&").replaceAll('"', '""') + '"';
export function extras(dir: string, s: Study) {
  const out = join(dir, "extras");
  mkdirSync(out);
  const tex = readFileSync(join(dir, "main.tex"), "utf8");
  function expand(value: string) {
    return value.replace(/@value\(([\w-]+)\)/g, (_, id) => {
      const c = s.calculations?.find((c) => c.id === id);
      if (!c) throw Error("Missing calculation " + id);
      return c.expected + (c.unit ? " " + c.unit : "");
    });
  }
  function legacy(id: string) {
    const chunk =
      tex.split("\\begin{practice}{" + id + "}")[1] ?? tex.split("\\task{" + id + "}")[1];
    if (!chunk) throw Error("Missing task " + id);
    return chunk
      .replace(/^\{[^}]*\}/, "")
      .split(/\\end\{practice\}|\\task\{|\n\s*\n/)[0]
      .replace(/~?\\ref\{([^}]+)\}/g, " ($1 in the guide)")
      .replaceAll("~", " ")
      .replaceAll("$", "")
      .replaceAll("\\%", "%")
      .replace(/\s+/g, " ")
      .trim();
  }
  const tasks = s.exercises
    .filter((e) => e.kind === "independent")
    .map((e) => ({
      id: e.id,
      answer: e.answer,
      question: expand(e.prompt ?? legacy(e.id)),
      solution: expand(
        e.solution ? e.solution + " " + e.rationale + " " + e.mistake : legacy(e.answer),
      ),
    }));
  for (const name of ["exercises", "solutions"]) {
    const file = join(out, name + ".tex");
    const parts = [
      "\\documentclass[12pt,a4paper]{article}",
      "\\usepackage{notaya}",
      "\\begin{document}",
      "\\section*{" + escapeTex(s.topic) + "}",
      ...tasks.map(
        (q, i) =>
          "\\task{" +
          (name === "exercises" ? q.id : q.answer) +
          "}{" +
          (i + 1) +
          ".} " +
          escapeTex(name === "exercises" ? q.question : q.solution),
      ),
      "\\end{document}",
    ];
    writeFileSync(file, parts.join("\n\n"));
    buildPdf(file);
  }
  const cards = new Map<string, string>();
  for (const c of s.concepts)
    if (c.definition) cards.set("Explain " + c.name, expand(c.definition));
  for (const e of tasks) cards.set(e.question, e.solution);
  writeFileSync(
    join(out, "flashcards.csv"),
    "Question,Answer\r\n" + [...cards].map(([q, a]) => csv(q) + "," + csv(a)).join("\r\n") + "\r\n",
  );
  writeFileSync(
    join(out, "revision-plan.md"),
    [
      "# " + s.topic,
      "Now, explain the central idea without notes.",
      "Day 1 — Reconstruct the following ideas.",
      ...s.goals.map((g) => "- " + g.task),
      "Day 3 — Change one condition in an exercise.",
      "Day 7 — Combine two concepts in a new example.",
      "Day 14 — Teach the explanation from memory.",
      "Day 30 — Solve a new case and diagnose any errors.",
    ].join("\n\n"),
  );
  for (const [name, data] of [
    ["glossary", s.concepts],
    ["sources", s.sources],
    ["tasks", tasks],
  ])
    writeFileSync(join(out, name + ".json"), JSON.stringify(data, null, 2));
  return out;
}
