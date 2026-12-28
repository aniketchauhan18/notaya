import { resource, defaults } from "../core/paths.js";
import { parse, stringify } from "yaml";
import { z } from "zod";
import { basename, join, resolve, sep } from "node:path";
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, lstatSync } from "node:fs";
import { schema, type Diagnostic } from "../research/study.js";

const text = z.string().trim().min(1);
const id = text.regex(/^[a-zA-Z][a-zA-Z0-9-]*$/);
const question = z.object({ prompt: text, solution: text, rationale: text, mistake: text });
const cell = z.union([z.string(), z.number()]).transform(String);
const block = z.union([
  z.object({ text }).strict(),
  z
    .object({
      code: z
        .object({
          lang: text.default("text"),
          caption: text.optional(),
          filename: text.optional(),
          source: z.string().min(1),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      table: z
        .object({ caption: text, head: z.array(text).min(1), rows: z.array(z.array(cell)).min(1) })
        .strict(),
    })
    .strict(),
]);
const chapter = z
  .object({
    title: text,
    objective: text,
    concept: text,
    requires: z.array(id).default([]),
    motivation: text,
    definition: text,
    body: z.union([text, z.array(block).min(1)]),
    boundary: text,
    misconception: text,
    question: text,
    challenge: text,
    conclusion: text,
    status: z.enum(["answered", "limited", "open"]),
    gap: text.optional(),
    claims: z.array(schema.shape.claims.element.omit({ section: true })),
    worked: question,
    workedGrid: z.object({
      rows: z.number().int().min(1).max(6),
      columns: z.number().int().min(1).max(8),
    }).strict().optional(),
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
    shortTitle: text.optional(),
    subtitle: text.optional(),
    language: text.optional(),
    workspace: z.boolean().default(false),
    glossary: z.array(z.object({ term: text, meaning: text }).strict()).default([]),
    review: z.array(z.object({ question: text, answer: text }).strict()).default([]),
    audience: text.default(defaults.learning.audience),
    depth: z
      .enum(["foundation", "comprehensive", "advanced", "revision", "interview", "research"])
      .default(defaults.learning.depth as "comprehensive"),
    profile: text.default(defaults.document.profile),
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

// Common Unicode that pdfLaTeX cannot print directly, mapped to LaTeX.
// Anything else outside Latin scripts is an error naming the character and
// field, never silently dropped.
const unicode: Record<string, string> = {
  "→": "$\\rightarrow$",
  "←": "$\\leftarrow$",
  "⇒": "$\\Rightarrow$",
  "≤": "$\\leq$",
  "≥": "$\\geq$",
  "≠": "$\\neq$",
  "≈": "$\\approx$",
  "×": "$\\times$",
  "÷": "$\\div$",
  "±": "$\\pm$",
  "−": "$-$",
  "–": "--",
  "—": "--",
  "…": "\\dots{}",
  "•": "\\textbullet{}",
  "‘": "`",
  "’": "'",
  "“": "``",
  "”": "''",
  " ": "~",
};
function checkUnicode(s: string, field: string) {
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (code < 128 || (code >= 0xc0 && code <= 0x24f) || ch in unicode) continue;
    throw Error(
      "Unsupported character " +
        JSON.stringify(ch) +
        " (U+" +
        code.toString(16).toUpperCase() +
        ") in field " +
        field +
        "; replace it or use maths markup",
    );
  }
}
export function escapeTex(s: string, field = "text") {
  checkUnicode(s, field);
  const parts = [...s].map((ch) => unicode[ch] ?? null);
  let out = "";
  [...s].forEach((ch, i) => {
    if (parts[i] !== null) out += "\u0001" + i + "\u0002";
    else out += ch;
  });
  out = out.replace(
    /[\\{}%$&#_^~]/g,
    (c) =>
      ({ "\\": "\\textbackslash{}", "^": "\\textasciicircum{}", "~": "\\textasciitilde{}" })[c] ??
      "\\" + c,
  );
  // Typographic quotes outside code and maths.
  out = out.replace(/\u0001(\d+)\u0002/g, (_, i) => parts[Number(i)]!);
  out = out
    .replace(/"([^"\n]*)"/g, "``$1''")
    .replace(/(^|[\s(])'(?=[A-Za-z0-9])/g, "$1`")
    .replace(/'/g, "'");
  return out;
}
function escapeCode(s: string, field: string) {
  checkUnicode(s, field);
  const escaped = s.replace(
    /[\\{}%$&#_^~]/g,
    (c) =>
      ({ "\\": "\\textbackslash{}", "^": "\\textasciicircum{}", "~": "\\textasciitilde{}" })[c] ??
      "\\" + c,
  );
  if (/^ +$/.test(escaped)) return "\\hspace*{" + escaped.length + "\\fontdimen2\\font}";
  return escaped
    .replace(/^ +/, (m) => "\\hspace*{" + m.length + "\\fontdimen2\\font}")
    .replace(/ +$/, (m) => "\\hspace*{" + m.length + "\\fontdimen2\\font}")
    .replace(/ {2,}/g, (m) => " \\hspace*{" + (m.length - 1) + "\\fontdimen2\\font}");
}

const mathsCommands = new Set(
  (
    "frac sqrt sum prod int lim alpha beta gamma delta epsilon zeta eta theta iota kappa " +
    "lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega Gamma Delta Theta Lambda " +
    "Xi Pi Sigma Phi Psi Omega times div pm mp cdot ast circ oplus otimes neq leq geq " +
    "approx equiv sim propto in notin subset subseteq supset cup cap forall exists neg " +
    "land lor implies iff Rightarrow Leftarrow Leftrightarrow rightarrow leftarrow " +
    "uparrow downarrow mapsto longrightarrow hookrightarrow langle rangle lfloor rfloor " +
    "lceil rceil left right big Big bigg Bigg sin cos tan log ln exp max min sup inf det " +
    "gcd hat bar vec dot ddot tilde overline underline overbrace underbrace mathbb " +
    "mathcal mathbf mathrm text infty partial nabla emptyset quad qquad"
  ).split(" "),
);
function maths(s: string, field: string) {
  checkUnicode(s, field);
  for (const m of s.matchAll(/\\([A-Za-z]+)/g))
    if (!mathsCommands.has(m[1]))
      throw Error("Maths command \\" + m[1] + " is not allowed in field " + field);
  if (/[^A-Za-z0-9\\{}^_()[\]+-=<>.,;:!|' ]/.test(s))
    throw Error("Unsupported character in maths in field " + field + ": " + s);
  return "$" + s.trim() + "$";
}

export type InlineToken =
  | { kind: "text"; value: string }
  | { kind: "escape"; value: string }
  | { kind: "value"; id: string }
  | { kind: "url"; value: string }
  | { kind: "code"; value: string }
  | { kind: "bold"; tokens: InlineToken[] }
  | { kind: "italic"; tokens: InlineToken[] }
  | { kind: "math"; value: string };

export function parseInline(s: string, field = "text"): InlineToken[] {
  const tokens: InlineToken[] = [];
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    if (/^\\[$`*]/.test(rest)) {
      tokens.push({ kind: "escape", value: rest[1] });
      i += 2;
      continue;
    }
    const value = /^@value\(([a-zA-Z][a-zA-Z0-9-]*)\)/.exec(rest);
    if (value) {
      tokens.push({ kind: "value", id: value[1] });
      i += value[0].length;
      continue;
    }
    const url = /^https?:\/\/[^\s)]+/.exec(rest);
    if (url) {
      const clean = url[0].replace(/[.,;:]$/, "");
      tokens.push({ kind: "url", value: clean });
      i += clean.length;
      continue;
    }
    const code = /^`([^`\n]+)`/.exec(rest);
    if (code) {
      tokens.push({ kind: "code", value: code[1] });
      i += code[0].length;
      continue;
    }
    const bold = /^\*\*([^*\n]+)\*\*/.exec(rest);
    if (bold) {
      tokens.push({ kind: "bold", tokens: parseInline(bold[1], field) });
      i += bold[0].length;
      continue;
    }
    const italic = /^\*([^*\n]+)\*/.exec(rest);
    if (italic) {
      tokens.push({ kind: "italic", tokens: parseInline(italic[1], field) });
      i += italic[0].length;
      continue;
    }
    const math = /^\$([^$\n]+)\$/.exec(rest);
    if (math) {
      tokens.push({ kind: "math", value: math[1] });
      i += math[0].length;
      continue;
    }
    if (rest[0] === "`" || rest[0] === "$" || rest.startsWith("**"))
      throw Error("Unbalanced markup in field " + field + " near: " + rest.slice(0, 40));
    let j = i + 1;
    while (
      j < s.length &&
      !"`*$".includes(s[j]) &&
      !s.startsWith("@value(", j) &&
      !/^https?:\/\//.test(s.slice(j)) &&
      !(s[j] === "\\" && "$`*".includes(s[j + 1] ?? ""))
    )
      j++;
    tokens.push({ kind: "text", value: s.slice(i, j) });
    i = j;
  }
  return tokens;
}

// Safe rich text: `code`, **bold**, *italic*, $maths$ and @value(id).
// Raw TeX in the source is escaped, so \input{...} prints as text.
export function richText(s: string, field = "text", codeMarkId?: string): string {
  const render = (tokens: InlineToken[]): string =>
    tokens
      .map((tok) => {
        switch (tok.kind) {
          case "escape":
            return escapeTex(tok.value, field);
          case "value":
            return "\\studyvalue{" + tok.id + "}";
          case "url":
            return "\\url{" + tok.value.replace(/([%#])/g, "\\$1") + "}";
          case "code":
            return codeMarkId
              ? "\\notayamark{code-start}{" +
                  codeMarkId +
                  "}\\texttt{\\notayacodespace{" +
                  codeMarkId +
                  "}" +
                  escapeCode(tok.value, field) +
                  "}\\notayamark{code-end}{" +
                  codeMarkId +
                  "}"
              : "\\texttt{" + escapeCode(tok.value, field) + "}";
          case "bold":
            return "\\textbf{" + render(tok.tokens) + "}";
          case "italic":
            return "\\emph{" + render(tok.tokens) + "}";
          case "math":
            return maths(tok.value, field);
          case "text":
            return escapeTex(tok.value, field);
        }
      })
      .join("");
  return render(parseInline(s, field));
}

const languages: Record<string, string> = {
  riscv: "riscv",
  typescript: "TypeScript",
  ts: "TypeScript",
  javascript: "JavaScript",
  js: "JavaScript",
  python: "Python",
  c: "C",
  cpp: "C++",
  java: "Java",
  bash: "bash",
  sh: "bash",
};
export function codeBlock(
  lang: string,
  source: string,
  field: string,
  caption?: string,
  filename?: string,
) {
  if (/\\end\{lstlisting\}/.test(source))
    throw Error(
      "Code in field " + field + " contains \\end{lstlisting} and cannot be typeset safely",
    );
  checkUnicode(source, field);
  const lines = source.replace(/\n$/, "").split("\n").length;
  const options = ["style=notaya"];
  const known = languages[lang.toLowerCase()];
  if (known) options.push("language=" + known);
  if (caption) options.push("caption={" + escapeTex(caption, field) + "}");
  const head = filename ? ["\\codeheader{" + escapeCode(filename, field) + "}"] : [];
  // Short blocks stay intact: reserve their height so a listing never
  // splits with a single orphan line on the next page.
  const keep = lines <= 15 ? ["\\par\\Needspace{" + (lines + 4) + "\\baselineskip}"] : [];
  return [
    ...keep,
    ...head,
    "\\begin{lstlisting}[" + options.join(",") + "]",
    source.replace(/\n$/, ""),
    "\\end{lstlisting}",
  ].join("\n");
}

export function tableBlock(caption: string, head: string[], rows: string[][], field: string) {
  for (const row of rows)
    if (row.length !== head.length)
      throw Error(
        "Table row in field " + field + " has " + row.length + " cells, expected " + head.length,
      );
  const numeric = (v: string) => /^-?[\d.,]+$/.test(v.trim());
  const spec =
    head
      .map((_, col) =>
        col === 0
          ? "@{}l"
          : rows.every((r) => numeric(r[col]))
            ? "r"
            : ">{\\raggedright\\arraybackslash}X",
      )
      .join("") + "@{}";
  const changedCells = rows.reduce(
    (n, row, r) => n + (r > 0 ? row.filter((v, c) => c > 0 && v !== rows[r - 1][c]).length : 0),
    0,
  );
  const changed =
    changedCells > 0 && changedCells <= ((rows.length - 1) * (head.length - 1) * 17) / 20;
  const note =
    changed && rows.length > 1
      ? (/[.!?]$/.test(caption.trim()) ? " " : ". ") + "Bold cells changed from the row above."
      : "";
  const cellTex = (v: string, r: number, c: number) => {
    const body = richText(v, field);
    return changed && r > 0 && c > 0 && v !== rows[r - 1][c] ? "\\textbf{" + body + "}" : body;
  };
  return [
    "\\begin{table}[!ht]",
    "\\centering",
    "\\caption{" + richText(caption, field) + note + "}",
    "\\begin{tabularx}{\\linewidth}{" + spec + "}",
    "\\toprule",
    head.map((h) => "\\textbf{" + richText(h, field) + "}").join(" & ") + " \\\\",
    "\\midrule",
    ...rows.map((row, r) => row.map((v, c) => cellTex(v, r, c)).join(" & ") + " \\\\"),
    "\\bottomrule",
    "\\end{tabularx}",
    "\\end{table}",
  ].join("\n");
}

// Block-level rich text for lesson bodies: fenced code, lists and
// blank-line paragraphs on top of the inline markup.
export function richBlocks(s: string, field = "body"): string[] {
  const out: string[] = [];
  const lines = s.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = /^```(\S*)\s*$/.exec(line.trim());
    if (fence) {
      const start = i;
      i++;
      const buf: string[] = [];
      while (i < lines.length && lines[i].trim() !== "```") buf.push(lines[i++]);
      if (i >= lines.length)
        throw Error("Unclosed code fence in field " + field + " at line " + (start + 1));
      i++;
      out.push(codeBlock(fence[1] || "text", buf.join("\n"), field));
      continue;
    }
    if (/^\s*-\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\s*\d+\.\s+/ : /^\s*-\s+/).test(lines[i]))
        items.push(lines[i++].replace(/^\s*(?:-|\d+\.)\s+/, ""));
      out.push(
        "\\begin{" +
          (ordered ? "enumerate" : "itemize") +
          "}\n" +
          items.map((item) => "\\item " + richText(item, field)).join("\n") +
          "\n\\end{" +
          (ordered ? "enumerate" : "itemize") +
          "}",
      );
      continue;
    }
    const buf = [line.trim()];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i].trim()) &&
      !/^\s*-\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    )
      buf.push(lines[i++].trim());
    out.push(richText(buf.join(" "), field));
  }
  return out;
}

// Running heads end on a whole word and drop trailing filler words, so a
// long title never prints cut in half.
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


// Guide quality gate: catches the faults a reader sees first. The same
// diagram reused across lessons, sentences repeated between lessons, and
// one-line lesson bodies. Duplication is an error; thinness is a warning
// because short revision lessons can be legitimate.
export function guideQuality(
  chapters: { key: string; bodyText: string; figureSpecs: string[] }[],
): { errors: string[]; warnings: Diagnostic[] } {
  const errors: string[] = [];
  const warnings: Diagnostic[] = [];
  const specOwner = new Map<string, string>();
  const sentenceOwner = new Map<string, string>();
  for (const c of chapters) {
    const words = c.bodyText.split(/\s+/).filter(Boolean).length;
    if (words < 80)
      warnings.push({
        code: "THIN_BODY",
        path: c.key,
        message: "Lesson " + c.key + " body is thin (" + words + " words); explain, do not summarise",
      });
    for (const spec of c.figureSpecs) {
      const owner = specOwner.get(spec);
      if (owner && owner !== c.key)
        errors.push(
          "Lessons " + owner + " and " + c.key + " reuse the identical diagram; draw a distinct figure per lesson",
        );
      else specOwner.set(spec, c.key);
    }
    for (const raw of c.bodyText.split(/(?<=[.!?])\s+/)) {
      const sentence = raw.trim().toLowerCase();
      if (sentence.split(/\s+/).length < 8) continue;
      const owner = sentenceOwner.get(sentence);
      if (owner && owner !== c.key)
        errors.push(
          "Sentence repeated in lessons " + owner + " and " + c.key + ": " + raw.trim().slice(0, 80),
        );
      else sentenceOwner.set(sentence, c.key);
    }
  }
  return { errors, warnings };
}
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
    if (sections.length && (a.profile === "book" || a.profile === "print")) body.push("\\clearpage");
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
      "\\textbf{" +
        t(c.concept, field("concept")) +
        ".} " +
        t(c.definition, field("definition")),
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
        "\\nyquestion{" + id + "}{" + qlabel + "} \\notayamark{prompt-start}{" +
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
