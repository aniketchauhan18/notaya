import { calculation, checkCalculations } from "./calculation.js";
import { z } from "zod";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, relative, resolve, isAbsolute } from "node:path";
const text = z.string().trim().min(1);
const id = text.regex(/^[A-Za-z][A-Za-z0-9:._-]*$/);
const ids = z.array(id).min(1);
const date = z.iso.date();
const source = z
  .object({
    id,
    title: text,
    creator: text,
    published: text,
    accessed: date,
    version: text.optional(),
    quality: z
      .object({
        type: text,
        authority: text,
        relevance: text,
        currency: text,
        limitations: text,
        access: z.enum(["inspected", "unavailable"]),
      })
      .optional(),
    url: z.url({ protocol: /^https?$/ }).optional(),
    file: text.optional(),
  })
  .refine((s) => !!s.url !== !!s.file, "Provide one URL or file");
export const schema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  research: z
    .object({
      questions: z
        .array(
          z.object({
            goal: id,
            question: text,
            claims: z.array(id),
            challenge: text,
            conclusion: text,
            status: z.enum(["answered", "limited", "open"]),
            gap: text.optional(),
          }),
        )
        .min(1),
      searches: z.array(
        z.object({
          method: z.enum(["web", "supplied"]),
          query: text,
          kept: z.array(id),
          decision: text,
        }),
      ),
    })
    .optional(),
  topic: text,
  calculations: z.array(calculation).optional(),
  learningDepth: z
    .enum(["foundation", "comprehensive", "advanced", "revision", "interview", "research"])
    .optional(),
  profile: z.enum(["book", "textbook", "compact", "mobile", "print", "one-page"]).optional(),
  audience: text,
  depth: z.enum(["quick", "full", "exhaustive"]),
  sourceMode: z.enum(["web", "supplied", "mixed", "provisional"]),
  scope: text,
  exclusions: z.array(text),
  researchDate: date,
  gaps: z.array(text),
  stopReason: text,
  sections: z
    .array(
      z.object({
        id,
        steps: z.array(z.object({ action: z.enum(["teach", "use"]), concept: id })).min(1),
      }),
    )
    .min(1),
  concepts: z
    .array(
      z.object({
        id,
        name: text,
        requires: z.array(id),
        assumed: z.boolean(),
        definition: text.optional(),
        motivation: text.optional(),
        misconception: text.optional(),
        boundary: text.optional(),
      }),
    )
    .min(1),
  goals: z.array(z.object({ id, task: text, concepts: ids, section: id })).min(1),
  exercises: z
    .array(
      z.object({
        id,
        goal: id,
        kind: z.enum(["worked", "guided", "independent"]),
        answer: id,
        rationale: text,
        prompt: text.optional(),
        solution: text.optional(),
        hint: text.optional(),
        change: text.optional(),
        mistake: text,
      }),
    )
    .min(1),
  claims: z.array(
    z.object({
      id,
      statement: text,
      section: id,
      conditions: text,
      kind: z.enum(["fact", "contested", "hypothetical", "derived"]),
      evidence: z
        .array(
          z.object({
            source: id,
            locator: text,
            origin: id.optional(),
            finding: text.optional(),
            role: z.enum(["supports", "challenges", "qualifies"]).optional(),
          }),
        )
        .default([]),
      reasoning: text.optional(),
      inputs: z.array(id).default([]),
      limitation: text.optional(),
    }),
  ),
  sources: z.array(source),
  figures: z.array(
    z.object({
      id,
      section: id,
      question: text,
      concepts: ids,
      spec: text.endsWith(".spec.json"),
      alt: text,
      exports: z.array(z.enum(["png", "excalidraw", "mmd"])).min(1),
    }),
  ),
});
export type Study = z.infer<typeof schema>;
export type Diagnostic = { code: string; path: string; message: string };
export function researchSummary(s: Study) {
  if (s.schemaVersion === 1 || !s.research)
    return { version: s.schemaVersion, coverage: "unrecorded" };
  return {
    version: s.schemaVersion,
    questions: s.research.questions.map(({ goal, status, gap }) => ({ goal, status, gap })),
    evidence: s.claims
      .filter((c) => c.evidence.length)
      .map((c) => ({
        claim: c.id,
        supportingOrigins: new Set(
          c.evidence
            .filter((e) => e.role === "supports")
            .map((e) => e.origin)
            .filter(Boolean),
        ).size,
        counterpoints: c.evidence.filter((e) => e.role === "challenges" || e.role === "qualifies")
          .length,
      })),
  };
}

function reviewResearch(s: Study, errors: Diagnostic[], warnings: Diagnostic[]) {
  const issue = (code: string, path: string, message: string) =>
    errors.push({ code, path, message });
  if (s.schemaVersion === 1) {
    if (s.research) issue("VERSION", "schemaVersion", "Use version 2 for research records");
    return;
  }
  if (!s.research) {
    issue("RESEARCH", "research", "Add questions and search decisions");
    return;
  }
  if (!s.research.searches.length && s.sourceMode !== "provisional")
    issue("SEARCH", "research.searches", "Record the actual lookups or use provisional mode");
  const reached = new Set<string>();
  const claims = new Map(s.claims.map((c) => [c.id, c]));
  function trace(key: string) {
    if (reached.has(key)) return;
    reached.add(key);
    for (const input of claims.get(key)?.inputs ?? []) trace(input);
  }
  for (const g of s.goals)
    if (!s.research.questions.some((q) => q.goal === g.id))
      issue("COVERAGE", g.id, "Map a research question to this goal");
  for (const q of s.research.questions) {
    if (!s.goals.some((g) => g.id === q.goal)) issue("UNKNOWN", q.goal, "Unknown research goal");
    for (const key of q.claims) {
      if (!claims.has(key)) issue("UNKNOWN", q.goal, "Unknown claim " + key);
      trace(key);
    }
    if (q.status !== "open" && q.claims.every((key) => claims.get(key)?.kind === "hypothetical"))
      issue("SUPPORT", q.goal, "Examples alone cannot answer a research question");
    if (q.status !== "answered" && !q.gap) issue("GAP", q.goal, "Explain what remains uncertain");
    if (q.status === "open") warnings.push({ code: "OPEN", path: q.goal, message: q.question });
  }
  for (const c of s.claims) {
    if (!reached.has(c.id)) issue("ORPHAN", c.id, "Connect claim to a question or derivation");
    if (c.kind === "derived" && !c.reasoning)
      issue("REASONING", c.id, "Explain how the inputs yield this conclusion");
    if (c.kind !== "derived" && c.inputs.length)
      issue("INPUTS", c.id, "Only deductions take claim inputs");
    for (const [i, e] of c.evidence.entries()) {
      if (!e.origin || !e.finding || !e.role)
        issue(
          "PASSAGE",
          c.id + ".evidence." + i,
          "Record the underlying evidence, finding and role",
        );
    }
    if (["fact", "contested"].includes(c.kind) && !c.evidence.some((e) => e.role === "supports"))
      issue("SUPPORT", c.id, "Identify a passage that directly supports the assertion");
    if (
      c.kind === "contested" &&
      !c.evidence.some((e) => e.role === "challenges" || e.role === "qualifies")
    )
      issue("COUNTERPOINT", c.id, "Document a counterargument or limitation in the evidence");
  }
  const retained = new Set<string>();
  for (const [i, search] of s.research.searches.entries()) {
    const path = "research.searches." + i;
    if (
      (s.sourceMode === "supplied" && search.method === "web") ||
      (s.sourceMode === "web" && search.method === "supplied")
    )
      issue("SOURCE_MODE", path, "Search conflicts with declared access");
    for (const key of search.kept) {
      const src = s.sources.find((x) => x.id === key);
      if (!src) issue("UNKNOWN", path, "Unknown retained source " + key);
      else if (Boolean(src.file) !== (search.method === "supplied"))
        issue("SOURCE_MODE", path, "Source does not match search method");
      retained.add(key);
    }
  }
  for (const src of s.sources) {
    if (!retained.has(src.id)) issue("SEARCH", src.id, "Record why the source was retained");
    if (src.accessed > s.researchDate) issue("DATE", src.id, "Source accessed after research date");
  }
}
export function local(root: string, path: string) {
  const base = realpathSync(root),
    full = resolve(base, path);
  const rel = relative(base, existsSync(full) ? realpathSync(full) : full);
  if (isAbsolute(path) || rel === ".." || rel.startsWith("../") || isAbsolute(rel))
    throw Error("Path must stay in the guide: " + path);
  return full;
}
export function validateStudy(raw: unknown, root: string) {
  const errors: Diagnostic[] = [],
    warnings: Diagnostic[] = [];
  const fail = (code: string, path: string, message: string) => {
    errors.push({ code, path, message });
  };
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    for (const i of parsed.error.issues) fail("SCHEMA", i.path.join("."), i.message);
    return { errors, warnings };
  }
  const s = parsed.data;
  if (!s.claims.length && !(s.schemaVersion >= 2 && s.sourceMode === "provisional"))
    fail("EVIDENCE", "claims", "Record the central claims");
  reviewResearch(s, errors, warnings);
  checkCalculations(s.calculations ?? [], errors);
  for (const c of s.calculations ?? [])
    if (
      !s.sections.some((x) => x.id === c.section) ||
      (c.answer &&
        !s.exercises.some(
          (e) =>
            e.answer === c.answer &&
            s.goals.some((g) => g.id === e.goal && g.section === c.section),
        ))
    )
      fail("CALCULATION_TARGET", c.id, "Unknown lesson or answer");
  if (s.schemaVersion === 3) {
    for (const src of s.sources) {
      if (!src.quality)
        fail("QUALITY", src.id, "Record authority, relevance, currency, limitations and access");
      else if (src.quality.access !== "inspected")
        fail("ACCESS", src.id, "Remove uninspected evidence and mark the gap");
    }
    for (const c of s.concepts)
      if (!c.assumed && (!c.definition || !c.motivation || !c.boundary || !c.misconception))
        fail("FOUNDATIONS", c.id, "Explain the motivation, definition, misconception and boundary");
    for (const g of s.goals) {
      const group = s.exercises.filter((e) => e.goal === g.id);
      if (!group.some((e) => e.kind === "guided" && e.hint))
        fail("GUIDANCE", g.id, "Add a guided exercise with a hint");
      if (!group.some((e) => e.kind === "independent" && e.change))
        fail("TRANSFER", g.id, "Describe the changed condition in an independent problem");
      const seen = new Set<string>();
      for (const e of group) {
        if (!e.prompt || !e.solution) fail("ANSWER", e.id, "Record the prompt and solution");
        const key = e.prompt?.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
        if (key && seen.has(key)) fail("DUPLICATE_TASK", e.id, "Change the task");
        if (key) seen.add(key);
      }
    }
    const origins = new Map<string, string>();
    for (const c of s.claims)
      for (const e of c.evidence) {
        const src = s.sources.find((x) => x.id === e.source);
        const key = JSON.stringify([src?.file ?? src?.url, e.locator]);
        if (e.origin && origins.has(key) && origins.get(key) !== e.origin)
          fail("ORIGIN", c.id, "Identical evidence cannot count as independent origins");
        if (e.origin) origins.set(key, e.origin);
      }
  }
  const all = new Set<string>();
  function unique(key: string, path: string) {
    if (all.has(key)) fail("DUPLICATE", path, "Choose a unique ID for " + key);
    all.add(key);
  }
  for (const list of [s.sections, s.concepts, s.goals, s.exercises, s.claims, s.sources, s.figures])
    for (const item of list) unique(item.id, item.id);
  const checkFile = (path: string, key: string) => {
    try {
      if (!statSync(local(root, path)).isFile()) throw Error("Expected a file");
    } catch (e) {
      fail("FILE", key, String(e));
    }
  };
  const known = (list: { id: string }[], value: string, path: string) => {
    if (!list.some((item) => item.id === value)) fail("UNKNOWN", path, "Unknown ID " + value);
  };
  function graph(items: { id: string; edges: string[] }[]) {
    const nodes = new Map(items.map((i) => [i.id, i.edges]));
    const done = new Set<string>(),
      stack: string[] = [];
    function visit(key: string) {
      if (done.has(key)) return;
      if (stack.includes(key)) {
        fail("CYCLE", key, [...stack, key].join(" -> "));
        return;
      }
      stack.push(key);
      for (const dep of nodes.get(key) ?? []) {
        known(items, dep, key);
        visit(dep);
      }
      stack.pop();
      done.add(key);
    }
    for (const key of nodes.keys()) visit(key);
  }
  graph(s.concepts.map((c) => ({ id: c.id, edges: c.requires })));
  graph(s.claims.map((c) => ({ id: c.id, edges: c.inputs })));
  const taught = new Set(s.concepts.filter((c) => c.assumed).map((c) => c.id));
  const available = new Map<string, Set<string>>();
  for (const c of s.concepts)
    if (c.assumed && c.requires.length) fail("ASSUMED", c.id, "Baseline knowledge must be a root");
  for (const section of s.sections) {
    for (const [i, step] of section.steps.entries()) {
      const path = section.id + ".steps." + i;
      const c = s.concepts.find((c) => c.id === step.concept);
      if (!c) {
        fail("UNKNOWN", path, step.concept);
        continue;
      }
      if (step.action === "teach") {
        if (taught.has(c.id)) fail("RETEACH", path, "Use instead of reintroducing " + c.id);
        for (const req of c.requires)
          if (!taught.has(req)) fail("ORDER", path, "Teach " + req + " before " + c.id);
        taught.add(c.id);
      } else if (!taught.has(c.id)) fail("ORDER", path, "Explain " + c.id + " before use");
    }
    available.set(section.id, new Set(taught));
  }
  for (const c of s.concepts) if (!taught.has(c.id)) fail("UNTAUGHT", c.id, "Missing explanation");
  for (const x of [...s.goals, ...s.figures]) {
    known(s.sections, x.section, x.id);
    for (const c of x.concepts)
      if (!available.get(x.section)?.has(c)) fail("ORDER", x.id, "Missing prerequisite " + c);
  }
  for (const g of s.goals)
    for (const kind of ["worked", "independent"])
      if (!s.exercises.some((e) => e.goal === g.id && e.kind === kind))
        fail("EXERCISE", g.id, "Add " + kind + " exercise");
  for (const e of s.exercises) {
    known(s.goals, e.goal, e.id);
    unique(e.answer, e.id + ".answer");
  }
  for (const c of s.claims) {
    known(s.sections, c.section, c.id);
    if (["fact", "contested"].includes(c.kind) && !c.evidence.length)
      fail("EVIDENCE", c.id, "Cite a passage");
    if (c.kind === "contested" && !c.limitation) fail("LIMIT", c.id, "Describe uncertainty");
    if (c.kind === "derived" && !c.inputs.length)
      fail("INPUTS", c.id, "Identify supporting claims");
    for (const ref of c.evidence) known(s.sources, ref.source, c.id);
  }
  for (const src of s.sources) {
    if (src.file) checkFile(src.file, src.id);
    if (s.sourceMode === "supplied" && src.url) fail("SOURCE_MODE", src.id, "Use a supplied file");
    if (!s.claims.some((c) => c.evidence.some((e) => e.source === src.id)))
      fail("UNUSED", src.id, "Source has no supporting role");
  }
  for (const f of s.figures) {
    checkFile(f.spec, f.id);
    if (!f.exports.includes("png") || !f.exports.includes("excalidraw"))
      fail("EXPORTS", f.id, "Declare PNG and Excalidraw");
  }
  if (!s.sources.length && s.sourceMode === "web")
    fail("EVIDENCE", "sources", "Web research needs at least one source");
  if (s.sourceMode === "provisional")
    warnings.push({ code: "PROVISIONAL", path: "sourceMode", message: "Research incomplete" });
  return { study: s, errors, warnings };
}
export function loadStudy(path: string) {
  return validateStudy(JSON.parse(readFileSync(path, "utf8")), dirname(path));
}
