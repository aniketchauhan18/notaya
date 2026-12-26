import { parse, stringify } from "yaml";
import { z } from "zod";
import { basename, join, resolve, sep } from "node:path";
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, lstatSync } from "node:fs";
import { schema } from "./study.js";

const text = z.string().trim().min(1);
const id = text.regex(/^[a-zA-Z][a-zA-Z0-9-]*$/);
const question = z.object({ prompt: text, solution: text, rationale: text, mistake: text });
const chapter = z
  .object({
    title: text,
    objective: text,
    concept: text,
    requires: z.array(id).default([]),
    motivation: text,
    definition: text,
    body: text,
    boundary: text,
    misconception: text,
    question: text,
    challenge: text,
    conclusion: text,
    status: z.enum(["answered", "limited", "open"]),
    gap: text.optional(),
    claims: z.array(schema.shape.claims.element.omit({ section: true })),
    worked: question,
    guided: question.extend({ hint: text }),
    independent: question.extend({ change: text }),
    figures: z
      .array(
        z.object({
          id,
          caption: text,
          question: text,
          spec: text.regex(/^[a-zA-Z0-9_/-]+\.spec\.json$/),
        }),
      )
      .default([]),
  })
  .strict();
const input = z
  .object({
    title: text,
    audience: text.default("Beginner"),
    depth: z
      .enum(["foundation", "comprehensive", "advanced", "revision", "interview", "research"])
      .default("comprehensive"),
    profile: text.default("book"),
    scope: text,
    exclusions: z.array(text).default([]),
    sourceMode: schema.shape.sourceMode,
    researchDate: schema.shape.researchDate,
    stopReason: text,
    gaps: z.array(text).default([]),
    sources: schema.shape.sources,
    searches: schema.shape.research.unwrap().shape.searches,
    chapters: z.record(id, chapter),
    calculations: z.array(z.unknown()).default([]),
  })
  .strict();
export function init(dir: string) {
  mkdirSync(dir);
  const blank = { prompt: "", solution: "", rationale: "", mistake: "" };
  writeFileSync(
    join(dir, "guide.yaml"),
    stringify({
      title: basename(dir),
      audience: "Beginner",
      depth: "comprehensive",
      profile: "book",
      scope: "",
      sourceMode: "provisional",
      researchDate: new Date().toISOString().slice(0, 10),
      stopReason: "",
      sources: [],
      searches: [],
      chapters: {
        intro: {
          title: "",
          objective: "",
          concept: "",
          requires: [],
          motivation: "",
          definition: "",
          body: "",
          boundary: "",
          misconception: "",
          question: "",
          challenge: "",
          conclusion: "",
          status: "open",
          gap: "",
          claims: [],
          worked: { ...blank },
          guided: { ...blank, hint: "" },
          independent: { ...blank, change: "" },
        },
      },
    }),
  );
}
export function escapeTex(s: string) {
  return s.replace(
    /[\\{}%$&#_^~]/g,
    (c) =>
      ({ "\\": "\\textbackslash{}", "^": "\\textasciicircum{}", "~": "\\textasciitilde{}" })[c] ??
      "\\" + c,
  );
}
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
    answers: string[] = [];
  const t = (s: string) =>
    escapeTex(s).replace(/@value\(([a-zA-Z][a-zA-Z0-9-]*)\)/g, "\\studyvalue{$1}");
  const body = [
    "\\documentclass[12pt,a4paper]{article}",
    "\\usepackage{notaya}",
    "\\notesinfo{" +
      t(a.title) +
      "}{" +
      t(a.audience) +
      "}{" +
      t(a.title.slice(0, 28)) +
      "}{Study guide}",
    "\\begin{document}",
    "\\notesopening",
    t(a.scope),
    "\\tableofcontents",
  ];
  for (const [key, c] of Object.entries(a.chapters)) {
    const concept = "concept-" + key,
      goal = "goal-" + key;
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
      "\\lesson{" + key + "}{" + t(c.title) + "}",
      "\\studyobjective{" + t(c.objective) + "}",
      t(c.motivation),
      "\\textbf{" + t(c.concept) + ".} " + t(c.definition),
      t(c.body),
    );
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
        "\\label{" +
          claim.id +
          "}" +
          t(claim.statement) +
          (refs.length ? "~\\cite{" + refs.join(",") + "}" : ""),
      );
      if (claim.reasoning) body.push(t(claim.reasoning));
      if (claim.limitation) body.push(t(claim.limitation));
    }
    for (const f of c.figures) {
      const { caption, ...rest } = f;
      figures.push({
        ...rest,
        section: key,
        concepts: [concept],
        alt: JSON.parse(read(f.spec)).alt,
        exports: ["png", "excalidraw", "mmd"],
      });
      body.push(
        "\\studyfigure{" +
          f.id +
          "}{" +
          f.spec.replace(".spec.json", ".png") +
          "}{" +
          t(caption) +
          "}",
      );
    }
    body.push(
      "\\textbf{Where it stops.} " + t(c.boundary),
      "\\textbf{Common mistake.} " + t(c.misconception),
    );
    body.push("\\studysummary{" + t(c.conclusion) + "}");
    if (c.gap) body.push("\\textbf{Uncertainty.} " + t(c.gap));
    for (const kind of ["worked", "guided", "independent"] as const) {
      const q = c[kind],
        id = key + "-" + kind,
        answer = id + "-answer";
      exercises.push({ ...q, id, goal, kind, answer });
      body.push(
        "\\task{" +
          id +
          "}{" +
          { worked: "Worked example", guided: "Try with a hint", independent: "Try independently" }[
            kind
          ] +
          "} " +
          t(q.prompt),
      );
      if (kind === "guided") body.push("Hint. " + t(c.guided.hint));
      (kind === "independent" ? answers : body).push(
        "\\task{" +
          answer +
          "}{" +
          (kind === "independent" ? t(c.title) : "Reasoning") +
          "} " +
          t(q.solution) +
          " " +
          t(q.rationale) +
          " " +
          t(q.mistake),
      );
    }
  }
  body.push(
    "\\topicheading{Recall and revisit}",
    "Explain the mechanism from memory. Tomorrow reconstruct the key steps. After three days change an assumption. In a week combine two ideas. After two weeks teach the topic. In a month solve an unfamiliar case.",
    "\\answerkey{solutions}{Solutions}",
    ...answers,
  );
  if (a.sources.length)
    body.push(
      "\\begin{thebibliography}{99}",
      ...a.sources.map(
        (s) =>
          "\\bibitem{" +
          s.id +
          "} " +
          t([s.creator, s.title, s.published, s.url ?? s.file].join(". ")),
      ),
      "\\end{thebibliography}",
    );
  body.push("\\end{document}");
  const { chapters, title, depth, searches, ...base } = a;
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
}
export function stage(src: string, out: string) {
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
  if (existsSync(join(out, "guide.yaml"))) author(out);
}
