import { freshDirectory } from "../core/filesystem.js";
import { resource, defaults } from "../core/paths.js";
import { parse, stringify } from "yaml";

import { basename, join, resolve, sep } from "node:path";
import { cpSync, readFileSync, writeFileSync, existsSync, lstatSync } from "node:fs";
import { type Diagnostic } from "../research/study.js";
import { input } from "./schema.js";
import { escapeTex, richText } from "./inline.js";
import { codeBlock, tableBlock, richBlocks } from "./blocks.js";
import { guideQuality } from "./quality.js";
export * from "./inline.js";
export * from "./blocks.js";
export * from "./quality.js";
export function init(dir: string) {
  freshDirectory(dir);
  const scaffold = parse(readFileSync(resource("assets/templates/chapters.yaml"), "utf8"));
  writeFileSync(
    join(dir, "guide.yaml"),
    stringify({
      title: basename(dir),
      audience: defaults.learning.audience,
      depth: defaults.learning.depth,
      profile: defaults.document.profile,
      scope: "",
      sourceMode: "provisional",
      researchDate: new Date().toISOString().slice(0, 10),
      stopReason: "",
      sources: [],
      searches: [],
      ...scaffold,
    }),
  );
}

export function shortTitle(title: string, explicit?: string) {
  const source = (explicit ?? title).replace(/[`*$]/g, "").trim();
  if (source.length <= 30) return source;
  const words = source.slice(0, 31).split(/\s+/);
  words.pop();
  const filler = new Set(["from", "of", "first", "the", "a", "an", "and", "to", "in", "for"]);
  while (words.length > 1 && filler.has(words.at(-1)!.toLowerCase())) words.pop();
  return words.join(" ") || source.slice(0, 30);
}

const babel: Record<string, string> = {
  en: "english",
  "en-gb": "british",
  "en-us": "american",
  de: "ngerman",
  fr: "french",
  es: "spanish",
};

export const compactContents = "\\shortcontents\\clearpage";
export function author(dir: string) {
  const read = (file: string) => readFileSync(join(dir, file), "utf8");
  const a = input.parse(parse(read("guide.yaml")));
  const sections = [],
    goals = [],
    concepts = [],
    claims = [],
    questions = [],
    exercises = [],
    figures = [],
    hints: string[] = [],
    answers: string[] = [];
  let qnum = 0;
  const t = (s: string, field = "text", codeMarkId?: string) => richText(s, field, codeMarkId);
  const plain = (s: string, field = "text") => escapeTex(s.replace(/[`*]/g, ""), field);
  const chapters = Object.entries(a.chapters);
  const quality = guideQuality(
    chapters.map(([key, c]) => ({
      key,
      bodyText:
        typeof c.body === "string"
          ? c.body
          : c.body.map((b) => ("text" in b ? b.text : "")).join(" "),
      figureSpecs: c.figures.map((f) => read(f.spec)),
    })),
  );
  if (quality.errors.length) throw Error(quality.errors.join("\n"));
  const subtitle = a.subtitle ?? "";
  const body = ["\\documentclass[12pt,a4paper]{article}", "\\usepackage{notaya}"];
  if (a.language) {
    const option = babel[a.language.toLowerCase()];
    if (!option) throw Error("Unsupported language " + a.language + " in field language");
    body.push("\\usepackage[" + option + "]{babel}");
  }
  body.push(
    "% field: title",
    "\\notesinfo{" +
      plain(a.title, "title") +
      "}{" +
      plain(subtitle, "subtitle") +
      "}{" +
      plain(shortTitle(a.title, a.shortTitle), "shortTitle") +
      "}{}",
    "\\begin{document}",
    "\\notesopening",
    "% field: scope",
    t(a.scope, "scope"),
  );
  if (a.sourceMode === "provisional" || a.gaps.length)
    body.push(
      "\\textbf{Provisional.} " +
        t(
          a.gaps.length
            ? "Research is limited: " + a.gaps.join("; ") + "."
            : "Based on limited research; treat unsettled points as provisional.",
          "gaps",
        ),
    );
  body.push(
    "\\begin{nyintro}{What you will be able to do}",
    ...chapters.map(([key, c]) => "\\item " + t(c.objective, "chapters." + key + ".objective")),
    "\\end{nyintro}",
    a.profile === "compact" && chapters.length <= 6 ? compactContents : "\\tableofcontents",
  );
  for (const [key, c] of chapters) {
    if (sections.length && (a.profile === "book" || a.profile === "print"))
      body.push("\\clearpage");
    const concept = "concept-" + key,
      goal = "goal-" + key;
    const field = (name: string) => "chapters." + key + "." + name;
    sections.push({ id: key, steps: [{ action: "teach", concept }] });
    goals.push({ id: goal, task: c.objective, section: key, concepts: [concept] });
    concepts.push({
      id: concept,
      name: c.concept,
      requires: c.requires.map((k) => "concept-" + k),
      assumed: false,
      definition: c.definition,
      motivation: c.motivation,
      boundary: c.boundary,
      misconception: c.misconception,
    });
    body.push(
      "% field: " + field("title"),
      "\\lesson{" + key + "}{" + t(c.title, field("title")) + "}",
      "\\markboth{" + plain(c.title, field("title")) + "}{}",
      t(c.motivation, field("motivation")),
      "\\textbf{" + t(c.concept, field("concept")) + ".} " + t(c.definition, field("definition")),
      "% field: " + field("body"),
    );
    if (typeof c.body === "string") body.push(...richBlocks(c.body, field("body")));
    else
      for (const item of c.body) {
        if ("text" in item) body.push(...richBlocks(item.text, field("body")));
        else if ("code" in item)
          body.push(
            codeBlock(
              item.code.lang,
              item.code.source,
              field("body"),
              item.code.caption,
              item.code.filename,
            ),
          );
        else
          body.push(
            tableBlock(item.table.caption, item.table.head, item.table.rows, field("body")),
          );
      }
    questions.push({
      goal,
      question: c.question,
      claims: c.claims.map((x) => x.id),
      challenge: c.challenge,
      conclusion: c.conclusion,
      status: c.status,
      gap: c.gap,
    });
    for (const claim of c.claims) {
      claims.push({ ...claim, section: key });
      const refs = [...new Set(claim.evidence.map((e) => e.source))];
      body.push(
        "% field: " + field("claims"),
        "\\label{" +
          claim.id +
          "}" +
          escapeTex(claim.statement, field("claims")) +
          (refs.length ? "~\\cite{" + refs.join(",") + "}" : "") +
          (claim.reasoning ? " " + t(claim.reasoning, field("claims")) : "") +
          (claim.limitation ? " " + t(claim.limitation, field("claims")) : ""),
      );
    }
    for (const f of c.figures) {
      const { caption, ...rest } = f;
      const spec = JSON.parse(read(f.spec));
      figures.push({
        ...rest,
        section: key,
        concepts: [concept],
        alt: spec.alt,
        exports: ["png", "excalidraw", "mmd"],
      });
      const boxes = Array.isArray(spec.boxes) ? spec.boxes.length : 8;
      const width =
        boxes <= 3 ? ".65\\linewidth" : boxes <= 6 ? ".92\\linewidth" : ".96\\linewidth";
      body.push(
        "% field: " + field("figures"),
        "\\studyfigure[" +
          width +
          "]{" +
          f.id +
          "}{" +
          f.spec.replace(".spec.json", ".png") +
          "}{" +
          t(caption, field("figures")) +
          "}",
      );
    }
    body.push(
      "\\nytakeaway{" + t(c.conclusion, field("conclusion")) + "}",
      t(c.boundary, field("boundary")),
      t(c.misconception, field("misconception")),
    );
    if (c.gap) body.push("\\textbf{Uncertainty.} " + t(c.gap, field("gap")));
    for (const kind of ["worked", "guided", "independent"] as const) {
      const q = c[kind],
        id = key + "-" + kind,
        answer = id + "-answer";
      exercises.push({ ...q, id, goal, kind, answer });
      qnum++;
      const qlabel = "Q" + qnum + ".";
      if (kind === "worked") body.push("\\nyactivity{Worked example}{10}");
      if (kind === "guided") body.push("\\nyactivity{Practice}{6}");
      body.push(
        "% field: " + field(kind),
        "\\nyquestion{" +
          id +
          "}{" +
          qlabel +
          "} \\notayamark{prompt-start}{" +
          id +
          "}" +
          t(
            q.prompt.trim().endsWith("?") ? q.prompt : q.prompt.trim() + "?",
            field(kind + ".prompt"),
            id,
          ) +
          "\\notayamark{prompt-end}{" +
          id +
          "}",
      );
      if (a.workspace && kind !== "worked") body.push("\\vspace{18pt}");
      const labelled =
        "\\nyanswer{" +
        answer +
        "}{" +
        qlabel +
        "}{" +
        t(q.solution, field(kind + ".solution"), answer) +
        "}{" +
        t(q.rationale, field(kind + ".rationale")) +
        "}{" +
        t(q.mistake, field(kind + ".mistake")) +
        "}";
      if (kind === "worked") {
        const grid = c.workedGrid;
        const visual = grid ? "\\nygrid{" + grid.rows + "}{" + grid.columns + "}" : "";
        body.push("\\begin{nyworked}{" + visual + "}\n" + labelled + "\n\\end{nyworked}");
      } else {
        if (kind === "guided")
          hints.push("\\textbf{Hint " + qlabel + "} " + t(c.guided.hint, field("guided.hint")));
        answers.push(labelled);
      }
    }
  }
  body.push("% field: review", "\\nyactivity{Quick check}{5}");
  if (a.review.length)
    body.push(
      "\\begin{enumerate}",
      ...a.review.map((r) => "\\item " + t(r.question, "review")),
      "\\end{enumerate}",
    );
  else if (chapters.length === 1)
    body.push(t(chapters[0][1].question, "chapters." + chapters[0][0] + ".question"));
  else
    body.push(
      "\\begin{enumerate}",
      ...chapters.map(([key, c]) => "\\item " + t(c.question, "chapters." + key + ".question")),
      "\\end{enumerate}",
    );
  if (a.glossary.length)
    body.push(
      "\\studyglossary",
      "\\begin{description}",
      ...a.glossary.map((g) => "\\item[" + t(g.term, "glossary") + "] " + t(g.meaning, "glossary")),
      "\\end{description}",
    );
  if (hints.length > 1) body.push("\\hintkey{hints}{Hints}");
  const solutionLink = "\\hyperref[solutions]{Solutions on page~\\pageref*{solutions}.}";
  if (hints.length === 1) body.push("{\\small " + hints[0] + "\\qquad " + solutionLink + "}");
  else if (hints.length) body.push(...hints, solutionLink);
  body.push("\\answerkey{solutions}{Solutions}", ...answers);
  if (a.review.length)
    body.push(
      "\\topicheading{Recall answers}",
      "\\begin{enumerate}",
      ...a.review.map((r) => "\\item " + t(r.answer, "review")),
      "\\end{enumerate}",
    );
  if (a.sources.length)
    body.push(
      "% field: sources",
      "{\\raggedright",
      "\\begin{thebibliography}{99}",
      ...a.sources.map((s) => {
        const parts = [s.creator, s.title];
        if (s.published && s.published.toLowerCase() !== "unknown") parts.push(s.published);
        let entry =
          "\\bibitem{" + s.id + "} " + parts.map((p) => plain(p, "sources")).join(". ") + ".";
        if (s.url) entry += "\n\\par\\url{" + s.url + "}";
        else if (s.file) entry += " " + plain(s.file, "sources") + ".";
        if (s.accessed) entry += " Accessed " + s.accessed + ".";
        return entry;
      }),
      "\\end{thebibliography}",
      "}",
    );
  body.push("\\end{document}");
  const { chapters: _chapters, title, depth, searches, ...base } = a;
  if (a.profile === "one-page")
    throw Error("Use notaya sheet INPUT.txt OUTPUT for single-page conversions");
  const study = {
    ...base,
    schemaVersion: 3,
    topic: title,
    learningDepth: depth,
    depth:
      depth === "research"
        ? "exhaustive"
        : ["revision", "interview"].includes(depth)
          ? "quick"
          : "full",
    research: { questions, searches },
    sections,
    concepts,
    goals,
    exercises,
    claims,
    figures,
  };
  writeFileSync(join(dir, "study.json"), JSON.stringify(study, null, 2) + "\n", { flag: "wx" });
  writeFileSync(join(dir, "main.tex"), body.join("\n\n") + "\n", { flag: "wx" });
  return quality.warnings;
}
export function stage(src: string, out: string): Diagnostic[] {
  if (!existsSync(join(src, "guide.yaml")) && !existsSync(join(src, "study.json")))
    throw Error("Expected guide.yaml or study.json in " + src);
  if (existsSync(out) || (resolve(out) + sep).startsWith(resolve(src) + sep))
    throw Error("Choose a new output outside the authoring folder");
  cpSync(src, out, {
    recursive: true,
    filter: (p) => {
      if (lstatSync(p).isSymbolicLink()) throw Error("Refusing link " + p);
      return true;
    },
  });
  if (existsSync(join(out, "guide.yaml"))) return author(out);
  return [];
}
