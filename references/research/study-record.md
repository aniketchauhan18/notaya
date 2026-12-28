# Study records v1 through v3

For new guides use the [v3 authoring workflow](../authoring.md). The examples below use v3. The CLI still accepts v2 records. V3 extends the research fields with passage checks, source quality notes, learning steps and structured exercise content.

Copy the [cache record](../../examples/learning/cache/study.json) or the [history record](../../examples/learning/history/study.json) and replace its content. The runtime schema in [schema.ts](../../scripts/research/schema.ts) controls field names. Use unique IDs starting with a letter. Keep inputs inside the guide directory. Use UTF-8, ISO dates and relative paths.

- Record topic, audience, scope, exclusions, researchDate, gaps, stopReason, depth (quick, full, exhaustive) and sourceMode (web, supplied, mixed, provisional).
- Concepts have a name, requires list and assumed flag. Assumed roots need no teaching step. List sections in teaching order. In steps, teach a concept once, then use it. Declare prior knowledge as assumptions only when the audience can reasonably supply it.
- A goal names an observable task, section and concepts. Exercises link to the goal and contain a kind (worked, guided, independent), answer ID, rationale and mistake. Include a worked case and independent task for every goal.
- For each claim record section, statement and conditions. For fact or contested, include evidence with source and precise locator. Contested claims need a limitation. Derived claims list inputs by claim ID. Mark hypothetical numbers in the text too. Sources require title, creator, published date or unknown, accessed date and a URL or supplied file. Add version for changing material.
- Figures may be empty. Otherwise supply section, concepts, question, spec ending in .spec.json, exact alt text and exports (png and excalidraw, optionally mmd). Include the corresponding PNG in main.tex.
- In TeX use section, exercise, answer and figure IDs verbatim in `\label{...}`. Place figure labels after captions. Use source IDs in `\cite{...}` and bibliography keys. Use Arabic page numbers for independent exercises and solutions. Use `\input` to split chapters while retaining one main auxiliary file.

Run `npm run verify:study -- GUIDE/study.json`. Exit 0 indicates structural success, 1 means a failed or provisional check, and 2 indicates invalid input. Provisional drafts may be built for inspection. Document checks do not judge passage relevance or actual teaching quality.

## Research fields for new guides

Use schemaVersion 2 or 3. Existing v1 files still load and their research coverage is reported as unrecorded. To migrate, add the following fields and change the version together.

- `research.questions[]` links a goal ID to a question, claims (IDs), challenge, conclusion and status (answered, limited or open). Include a gap for limited or open answers. Connect every claim directly or through a derivation. Open questions make final verification incomplete.
- `research.searches[]` records method (web or supplied), query or direct lookup, kept (source IDs) and decision. Record what actually happened. Every retained source needs a matching lookup. Research date is the final review date.
- Add origin, finding and role (supports, qualifies or challenges) to each evidence entry. Reuse the same origin ID for reports based on the same underlying evidence. The history pilot records both positions from a single review. Contested claims need a supporting passage, a qualification or challenge and a limitation.
- Add reasoning to each derived claim. Only derived claims accept inputs. See the cache threshold calculation. A hypothetical example alone cannot answer a research question.

The reported supportingOrigins count is based on declared origin IDs. It cannot establish independent corroboration or prove that a document was read.

When access is unavailable, provisional records may use empty searches and claims arrays. Mark unanswered questions open, give a gap and state what could not be checked. Do not invent evidence to fill the record.
