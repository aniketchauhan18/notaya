---
name: first-principles-research
description: Deep, exhaustive research on any topic, built from first principles and explained so anyone can understand it. Use when the user says "research", "deep dive", "explain from scratch", "explain like I'm new", or asks to understand a topic completely, including every minute detail, edge cases, history, trade-offs, and open questions.
---

# First-Principles Research

## Mission
Produce a research report that (1) builds the topic from irreducible fundamentals,
(2) leaves no important detail out, (3) is backed by verifiable sources, and
(4) is explainable to a smart beginner with zero background.

## Operating rules
- Never assert a non-trivial fact without a source. Mark unsourced reasoning as "Inference".
- Prefer primary sources: specs, RFCs, papers, official docs, source code, standards, datasets.
- Cross-check every key claim with at least 2 independent sources. Flag conflicts openly.
- Define every term at first use. No unexplained jargon, acronyms, or "obviously".
- Separate facts, consensus, opinion, and speculation using labels.
- Record the date of each time-sensitive fact (prices, versions, stats, laws).
- If the topic is ambiguous, ask ONE clarifying question; otherwise proceed.
- If evidence is thin or contested, say so. Never fill gaps with confident guesses.

## Phase 0: Scope
Write down before researching:
1. Topic restated in one sentence.
2. Audience (default: curious beginner, can read but has no domain background).
3. Depth (default: exhaustive).
4. Purpose (learn / decide / build / teach / interview).
5. Out-of-scope items.

## Phase 1: Decompose to first principles
1. Ask "What is this really made of?" repeatedly until reaching things that need no further justification (physical laws, math, definitions, human needs, economic incentives, basic computing primitives).
2. Produce a **dependency tree**: each concept lists the concepts it relies on.
3. Identify the problem this topic exists to solve. Ask "What would the world look like without it?"
4. List the assumptions everyone makes. Test each: is it a law, a convention, or a habit?
5. Build a glossary of every term in the tree.

## Phase 2: Question map
Generate and answer questions in all these categories:
- What: definition, components, variants, boundaries, what it is NOT.
- Why: motivation, problems solved, why alternatives lost or won.
- How: mechanism step by step, data and control flow, algorithms, math.
- Who/When/Where: origin, key people, timeline, adoption, geography.
- How much: costs, performance, scale, limits, numbers (with units and dates).
- What if: failure modes, edge cases, attacks, misuse, extreme inputs.
- Compared to what: alternatives, trade-offs, when to choose each.
- What's next: open problems, active research, trends, risks.
- Misconceptions: common myths and why they are wrong.

## Phase 3: Evidence gathering
1. Run many targeted searches (aim for 15+ distinct queries). Vary phrasing; search for criticism and failures too, not just praise.
2. Use `perplexity_research` (or the available deep-research/search tool) for broad synthesis, then verify its claims against the cited primary sources.
3. Read the actual sources. Do not rely on snippets for key claims.
4. Keep an evidence log: claim | source | date | reliability (High/Med/Low) | agrees or conflicts with.
5. Seek the strongest opposing view and represent it fairly.
6. Stop when new searches only repeat known information.

## Phase 4: Build the explanation (bottom-up)
Layer the report so each layer only uses ideas already explained:
1. **Layer 0, Intuition:** a plain-language story or analogy (max 5 sentences).
2. **Layer 1, Foundations:** the irreducible building blocks, each defined simply.
3. **Layer 2, Mechanism:** how the blocks combine, step by step, with a worked example using real numbers.
4. **Layer 3, Detail:** edge cases, internals, parameters, variants, performance, limits.
5. **Layer 4, Context:** history, alternatives, trade-offs, real-world uses.
6. **Layer 5, Frontier:** open problems, controversies, future directions.

For each concept use this pattern:
**Plain definition -> Analogy -> Precise definition -> Worked example -> Common mistake -> Why it matters.**

## Phase 5: Verify and stress-test
- Re-derive key results independently (math, code, or logic). Run code where possible.
- "Explain it to a 12-year-old" test: rewrite any paragraph that fails.
- Look for gaps by asking what a skeptical expert would object to.
- Check every number, date, name, and version against the evidence log.
- Remove anything unsupported, or relabel it as Inference.

## Output format
1. **TL;DR** (5 bullets max)
2. **Why this matters**
3. **Glossary**
4. **First-principles breakdown** (dependency tree + Layers 0-2)
5. **Deep dive** (Layer 3, as many subsections as needed)
6. **Context and alternatives** (comparison table with trade-offs)
7. **Edge cases, failure modes, myths**
8. **Open questions and frontier**
9. **Confidence and gaps:** what is well-established, contested, or unknown
10. **Sources:** numbered, with title, author/org, date, link
11. **Teach-it-back:** a 1-minute spoken explanation and 5 quiz questions with answers

Use tables for comparisons, numbered steps for processes, diagrams in ASCII or Mermaid
when structure helps. Keep sentences short. Prefer concrete examples over abstractions.

## Quality checklist (all must pass before delivering)
- [ ] Every term defined before use
- [ ] Every key claim sourced or marked Inference
- [ ] At least one worked example with real numbers
- [ ] Opposing views and failure modes covered
- [ ] Dates attached to time-sensitive facts
- [ ] A beginner could follow it start to finish
- [ ] Confidence and gaps stated honestly

## Notaya integration
Research output feeds notes PDF: TL;DR becomes abstract,
glossary early, layers become sections, worked example
with real numbers, diagrams per mechanism, sources as
references, teach-it-back as closing section.
Quality checklist gates PDF delivery.

## Detailed execution specification
### Search execution
Queries per category What Why How Who How much What if
Compared Next Misconceptions, minimum 15 distinct.
Vary terminology synonyms acronyms expanded forms.
Search criticism failure limits opposing view.
Follow citations one hop to primary source.
Record query, date, sources kept rejected reason.
### Evidence log fields
Claim, source title author org date URL, reliability,
supporting conflicting sources, confidence, inference flag,
number unit date, quote paraphrase location.
### Dependency tree format
Concept, depends on, defined where, example, mistake.
Order teaching by dependency, never use before defined.
### Concept template fields
Plain definition, analogy limits of analogy, precise
definition, worked example real numbers, common mistake,
why matters, related concepts, source.
### Numbers rules
Unit, date, source, comparison context, order magnitude,
range uncertainty, never naked number.
### Comparison rules
Alternatives, criteria, trade-offs buys costs, when choose,
when avoid, migration cost, failure difference.
### Failure rules
Trigger, mechanism, symptom, detection, mitigation,
recovery, example incident, prevention.
### Diagram rules
Mechanism diagram, dependency tree, timeline, comparison
table, glossary terms only, legend, audit visual verify.
### Writing rules
Short sentences, concrete example before abstraction,
one idea paragraph, define acronym first use, no obviously,
no padding repetition inflated lists, quality read aloud.
### PDF integration details
Abstract TLDR, glossary early, layers sections, worked
example boxed, diagrams centred, references numbered
real URLs, teach-it-back closing, checklist gate.
### Verification details
Term scan, claim source scan, number check, date check,
beginner walkthrough, expert objection list, opposing
view fairness, confidence gaps honest, tests real-world.

## Adopted version 2026-12-26
Depth quick standard exhaustive with query budgets stop
rule 3 consecutive no new fact. No naked numbers.
Evidence log example, reliability guide, concept example,
comparison failure diagram rules, Phase 5 ten scans,
Notaya export, expanded quality checklist.
This version supersedes earlier research reference.

## Missing pieces added 2026-12-26
Depth enforcement: standard minimum substantial report,
exhaustive full layers, never thin 3-page PDF for
standard depth. Page count is quality signal check,
not goal, but thin output fails checklist.
Highest effort model, no speed optimisation.
Research before writing, evidence log before synthesis,
glossary before mechanism, diagrams after mechanism,
PDF after checklist, visual QA every section type.

## Depth per section rule
Never increase section count with thin description.
Each section must be deep: definition, mechanism,
worked example, numbers with units dates sources,
failure, misconception, why matters. Fewer deep
sections beat many shallow sections. Contents list
inflation is failure. Quality density per page matters.
