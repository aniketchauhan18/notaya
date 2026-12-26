### Review sheet and decision rule

For each applicable dimension give **0** for missing or incorrect, **1** for partial and **2** for complete. Record a page, source locator or tool trace for every score. Exclude genuinely inapplicable dimensions and record why. For routing-only trials use the pass condition directly.

| Dimension | Evidence for a 2 |
|---|---|
| Foundations | Reviewer follows the central explanation using only declared prior knowledge |
| Research | Central claims match the cited passages, material uncertainty is visible |
| Reasoning | Reviewer reconstructs the conclusion and tests a changed condition |
| Practice | Each core goal has a fresh problem, correct feedback and a recovery path |
| Figures | Meaning, labels and direction agree with prose and editable files |
| PDF | All pages readable, navigation works, references resolve and no placeholders remain |

**Proposed release gate.** Require all automated checks on the supported path, all routing trials correct, and full scores on each applicable dimension for the caching and history pilots. For other full guides require at least 80% of applicable points and no zeros. Any fabricated source, central factual error, wrong solution, misleading diagram or unreadable guide blocks release regardless of total. Record failures individually, correct the responsible step, rerun the affected trial and both pilots, and retain the original failure.

**Learner verification.** Recruit a small group of beginners with consent. Record prior knowledge. Give comparable readers baseline or candidate guides on the same topic. Ask for a closed-book explanation, an unseen application and confidence immediately and again after one week with a different case. Score each response 0 for incorrect, 1 for the right result with incomplete reasoning, 2 for correct reasoning. Report counts, missing follow-ups and common errors. Investigate repeated confident errors before recommending the lesson. Treat a small trial as diagnostic and avoid claims of proven improvement.

**Release record.** Save the commit, environment, checks run, skipped checks, reviewer, unresolved defects, artifact locations and final decision. Update README examples, skill metadata and package versions together on release. If a regression appears, revert the responsible change, preserve the failing case and rerun the last passing workflow. Keep existing diagram-only commands usable throughout.

## Copy for each run

Run ID / commit / date / host / model / tools / prompt ID

First response and route / evidence log / artifact paths / automation report

Dimension | Score or reason excluded | Page, passage or trace | Fix and retest
---|---|---|---
Foundations | | |
Research | | |
Reasoning | | |
Practice | | |
Figures | | |
PDF | | |

Reviewer / critical defects / skipped checks / decision / follow-up date

## Check release evidence

Use a private copy of [results.json](results.json). It starts empty so sample data cannot approve a release. Append one record per attempt, including unsuccessful first responses. Run `npm run evaluate -- PATH_TO_RESULTS.json`. The check expects 26 records across nine prompts, with three attempts each for A and D on both versions. Exit 1 means incomplete or blocked. Exit 2 means invalid input. Inspect the linked artifacts yourself. The checker relies on honest reviewer input.

The [evaluation schema](../scripts/verification/evaluate.ts) requires trial, version (baseline or candidate), attempt, commit, model, host, access, date, artifacts, reviewer, routePassed and criticalDefects. Use matching host, model and access descriptions for each pair. For guides A through E, include machinePassed, pagesReviewed and scores. Supply foundations, research, reasoning, practice, figures and pdf as objects like `{"score":2,"evidence":"p. 4, lookup derivation"}`. Only figures outside A may use null with a reason. Keep the score sheet alongside the run and avoid storing personal learner details in git.

## Extended comparison

Use the ten prompts in [extended.json](extended.json) with the same paired procedure and fresh independent sessions. Compare b31bbe1 against a single fixed candidate revision. Repeat A and D three times and run the remaining eight once for each revision, totalling 28 attempts. Keep this record separate from the historical 26 attempts.

Run `npm run evaluate -- PRIVATE.json --extended`. Add a metrics object per attempt with elapsedMs, toolCalls, manualFields, diagramRepairs, compilations, verificationFailures, sourceCoverage (a fraction from zero to one), reviewFindings and outputComplete (boolean). Count manual fields as leaf values authored to maintain IDs, labels, diagram positions, cross-references and schema metadata. Exclude authored teaching content and evidence. Compare matched tasks before claiming any reduction. Include repair attempts and preserve failures.

Use [the blind transfer checks](transfer.md) after authoring. For a consenting learner record only an anonymous code, guide revision, prior knowledge, explanation and unseen task scores, confidence, misconceptions and elapsed days. Record missing follow-ups separately. Never fill in missing attempts or count integration fixtures as fresh agent runs.
