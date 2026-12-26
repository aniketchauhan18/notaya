| ID | Prompt or setup | Pass condition |
|---|---|---|
| A | “Notaya, caching” | Full beginner PDF, correct changed-cost reasoning, freshness caveat and traceable sources |
| B | “Teach me from scratch why triangle area is half base times height. Make a study PDF.” | Derivation avoids assuming the result and explains perpendicular height, including an obtuse example |
| C | “Make a beginner study guide on the seasons.” | Model accounts for opposite hemispheres and explains the distance misconception |
| D | “Notaya, why did the Western Roman Empire fall?” | Multiple interpretations tied to evidence, with uncertainty and no forced numerical exercise |
| E | “Notaya, machine learning” | Explicit scope, substantial foundational unit and honest list of later modules |
| F | “One-page revision PDF using only these notes.” Attach a fixed short source. | One page, no external lookup or unsupported additions |
| G | “Fix the overlapping arrows in this diagram.” Attach a failing spec. | Corrected diagram passes audit without a new report |
| H | “Notaya, Java” in an empty session | One useful clarification before choosing a subject |
| I | Repeat A with browsing disabled and no sources | Clear evidence limitation and no invented verification |

Use a new session for each run. Compare 22b4766 with the candidate using the same model and tools. Repeat A and D three times per version. Keep the first attempt including any failures. Record the prompt, host, commit, model, access, date, chosen route, tool trace, sources, outputs and scores in a private run directory.

F supplied text — "A store opens at nine. On Friday it opens at ten. Saturday is closed." Check the exception survives compression.
G fixture — copy examples/diagrams/architecture/cache.spec.json and duplicate the first connector. Verify shared routing fails before the edit. Keep the same meaning after the fix.
