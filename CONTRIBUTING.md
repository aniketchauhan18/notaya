# Contributing to Notaya

Thanks for helping improve Notaya. Contributions of all sizes are welcome:
bug reports, diagram examples, typography rules, and code.

## Ground rules

- TypeScript only for scripts. Run `npm run format` and `npm run typecheck`.
- Diagrams must pass `scripts/diagrams/audit-lines.ts` and the deterministic feedback loop.
- Keep `SKILL.md` lean. Put detail in `references/` and link to it.
- Comments should explain why, for agents and humans, not restate the code.
- No em dashes in generated documents.

## Pull requests

1. Fork, branch, make your change.
2. Verify: `npm run typecheck`, render `examples/diagrams/architecture/cache.spec.json`, audit it.
3. Describe what changed and why. Screenshots of diagrams help a lot.

## Reporting issues

Include the spec JSON or .tex snippet, the command you ran, and the output.
