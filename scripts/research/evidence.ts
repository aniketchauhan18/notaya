import type { Study, Diagnostic } from "./schema.js";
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

export function reviewResearch(s: Study, errors: Diagnostic[], warnings: Diagnostic[]) {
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
