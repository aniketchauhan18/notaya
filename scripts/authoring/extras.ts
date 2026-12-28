import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { type Study } from "../research/study.js";
import { buildPdf } from "../pdf/build-pdf.js";
import { escapeTex, richText } from "./inline.js";
import { sealExtras } from "../verification/extras.js";
const csv = (s: string) => '"' + s.replace(/^\s*[=+\-@]/, "'$&").replaceAll('"', '""') + '"';
export function packData(dir: string, s: Study) {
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
  const cards = new Map<string, string>();
  for (const c of s.concepts)
    if (c.definition) cards.set("Explain " + c.name, expand(c.definition));
  for (const e of tasks) cards.set(e.question, e.solution);
  const files: Record<string, string> = {
    "flashcards.csv":
      "Question,Answer\r\n" +
      [...cards].map(([q, a]) => csv(q) + "," + csv(a)).join("\r\n") +
      "\r\n",
    "revision-plan.md": [
      "# " + s.topic,
      "Now, explain the central idea without notes.",
      "Day 1 - Reconstruct the following ideas.",
      ...s.goals.map((g) => "- " + g.task),
      "Day 3 - Change one condition in an exercise.",
      "Day 7 - Combine two concepts in a new example.",
      "Day 14 - Teach the explanation from memory.",
      "Day 30 - Solve a new case and diagnose any errors.",
    ].join("\n\n"),
  };
  for (const [name, data] of [
    ["glossary", s.concepts],
    ["sources", s.sources],
    ["tasks", tasks],
  ])
    files[name + ".json"] = JSON.stringify(data, null, 2);
  return { files, tasks };
}
export function extras(dir: string, s: Study) {
  const out = join(dir, "extras");
  const { tasks, files } = packData(dir, s);
  const independent = s.exercises.filter((e) => e.kind === "independent");
  mkdirSync(out);
  for (const [name, data] of Object.entries(files)) writeFileSync(join(out, name), data);
  for (const name of ["exercises", "solutions"]) {
    const file = join(out, name + ".tex");
    const parts = [
      "\\documentclass[12pt,a4paper]{article}",
      "\\usepackage{notaya}",
      "\\begin{document}",
      "\\section*{" + escapeTex(s.topic) + "}",
      ...tasks.map((q, i) => {
        const prompt = name === "exercises";
        const id = prompt ? q.id : q.answer;
        const kind = prompt ? "prompt" : "answer";
        const value = prompt ? q.question : q.solution;
        const structured = prompt ? independent[i].prompt : independent[i].solution;
        const body = structured ? richText(value, id, id) : escapeTex(value);
        return (
          "\\task{" +
          id +
          "}{" +
          (i + 1) +
          ".} \\notayamark{" +
          kind +
          "-start}{" +
          id +
          "}" +
          body +
          "\\notayamark{" +
          kind +
          "-end}{" +
          id +
          "}"
        );
      }),
      "\\end{document}",
    ];
    writeFileSync(file, parts.join("\n\n"));
    buildPdf(file);
  }
  sealExtras(dir, s, { tasks, files });
  return out;
}
