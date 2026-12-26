import { checkCalculations } from "../verification/calculation.js";
import { schema, type Study, type Diagnostic } from "./schema.js";
import { reviewResearch } from "./evidence.js";
export * from "./schema.js";
export { researchSummary } from "./evidence.js";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, relative, resolve, isAbsolute } from "node:path";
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
