# Research from first principles

The reader should be able to reconstruct an explanation, predict what changes under different conditions, and trace what the explanation rests on. Keep the working evidence in [study.json](study-record.md). Teach the results in the PDF.

## 1. Turn a topic into an investigation

Assume a curious beginner unless the reader specifies otherwise. State the central question, prior knowledge, intended outcomes and exclusions. A bare topic gets a full guide. Respect source restrictions and page budgets.

- Quick review covers one mechanism, application and important boundary.
- Full develops each goal through the mechanism, evidence, alternatives where relevant, failure cases and practice.
- Exhaustive follows the material evidence back to its origins, compares methods and interpretations, and includes relevant history and open questions. Divide broad subjects into coherent modules. Name the boundary of the current guide.

For each goal write a question that a learner can answer or test. Work backwards from the answer to its prerequisites. What observation motivates this idea? Which parts are definitions, chosen conventions, observations or assumptions? What breaks if one is removed? Stop at the reader's declared baseline. Replace circular explanations with something they can observe or construct. Update the dependency map whenever research uncovers a missing step.

For example, “What is caching?” can conceal three different questions. Who supplies a missing copy? Under what conditions is checking it cheaper? Can a fast answer be wrong? These need a documented mechanism, a derivation and a counterexample respectively.

## 2. Decide what evidence could answer each question

| Question | Start with | Check before generalising |
|---|---|---|
| What does a system promise? | Applicable standard, specification or official implementation | Version, configuration, exceptions and whether the property is required or optional |
| Why does a mathematical result hold? | Definitions, assumptions and a derivation | Recompute the crucial step, test boundary cases and try relaxing one assumption |
| What happens in practice? | Original measurements, data and methods alongside a synthesis | Population, baseline, units, uncertainty, conditions, selection effects and independent replication |
| What caused an event? | Contemporary evidence plus scholarly interpretations | Provenance, missing records, chronology, incentives and rival causal mechanisms |
| Which design should I choose? | Constraints, measured workloads and documented trade-offs | Change the workload, failure costs or decision criterion and see if the recommendation reverses |

For an analogy, state which features carry over and which do not. A persuasive story can motivate a question. It cannot establish an empirical result.

## 3. Search in response to gaps

1. Orient with a reliable overview. Collect technical synonyms, alternative spellings, competing terms and original references. Search the full term as well as its acronym.
2. Open the underlying source. Find the relevant section, table, figure or passage and read enough surrounding material to identify its scope. Follow a summary to the original where feasible. If access stops at a review, attribute the interpretation to the review. Never imply direct access to an unread paper.
3. Seek the strongest plausible objection. Search a failed case, replication, alternative mechanism, changed version or disputed assumption. Try the specialist vocabulary of the opposing account. For settled definitions, test a boundary instead of manufacturing a dispute.
4. Return to questions with weak support. Record the actual query or direct lookup, method, retained source IDs and decision. An unsuccessful search may have an empty retained list. Explain material exclusions, such as mismatched versions or an inaccessible original. Avoid logging private input verbatim.
5. For supplied-only work search within the provided material. Respect the restriction even when a gap remains. If the requested evidence cannot be accessed, state the gap, narrow the answer or mark the work provisional. Never manufacture a search history.

For changing information, record the version, effective date and access date separately. Check whether the source has been superseded or corrected. If dates are unknown, say so. Do not imply a current answer from an undated snapshot.

## 4. Build and challenge the evidence record

Keep one testable assertion per claim. Preserve conditions and qualifiers. For each cited passage, paraphrase its actual finding, give the locator and mark how it relates to the assertion. A qualification limits the scope. A challenge offers contrary evidence. Neither counts as positive support on its own.

Track the underlying origin. A paper, a press release about it and a blog repeating it share one origin. Different web domains alone do not establish independence. For consequential or disputed claims seek independent support. Where it is unavailable, identify the dependence, bound the conclusion and surface that uncertainty to the learner. A single authoritative definition can suffice for what that authority specifies.

When sources disagree, compare definitions, population, period, methods, incentives and outcome measures before weighing them. Explain whether the conflict survives that comparison. Prefer evidence that directly answers the question. Avoid giving equally prominent treatment to weak objections. If disagreement matters, cite both positions, explain the stronger case and say what evidence would change the conclusion.

Separate observed inputs from invented teaching numbers. For a deduction, list the input claim IDs and show the essential reasoning. Recalculate independently, check units and limiting cases, and change an assumption. A valid deduction under hypothetical inputs remains conditional. Never convert it into a measured performance claim.

## 5. Decide when to stop

Review the questions individually. State the strongest conclusion the evidence supports, the attempted challenge and any remaining gap.

- **Answered** means the evidence or derivation resolves the scoped question and survives the relevant check.
- **Limited** means a narrower useful conclusion survives. Name the unresolved part in the record and beside the conclusion in the guide.
- **Open** means the promised learning outcome still lacks a defensible answer. Search again, revise the outcome transparently or deliver an explicitly incomplete draft. Optional frontier questions belong in gaps unless they are promised outcomes.

Stop when every promised outcome has a defensible answer and another search would repeat the same evidence. If constrained earlier, record the actual stopping reason. Page totals, source counts and query counts cannot measure this.

## 6. Audit the draft against the evidence

Run the study check. Then read backwards from each important assertion, diagram arrow, worked solution and numerical comparison to the cited passage or derivation. Would a skeptical reader reach the same conclusion from that material? Look for omitted conditions, a jump from association to causation, inconsistent units or a source that only mentions the topic. Repair or remove unsupported assertions.

Place citations beside the claims they support. For a disputed account, make the attribution and uncertainty visible in ordinary language. Teach in [prerequisite order](../learning/teaching.md), then give the learner a new case that would expose a misunderstanding. Keep search notes and machine diagnostics outside the lesson.
