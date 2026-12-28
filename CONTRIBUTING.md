# Contributing to Notaya

Thanks for helping improve Notaya. Contributions of all sizes are welcome:
bug reports, diagram examples, typography rules, and code.

## Ground rules

- Use TypeScript for the pipeline. Setup and packaging use standalone JavaScript modules so they can run before the TypeScript toolchain is available.
- Diagrams must pass `scripts/diagrams/audit-lines.ts` and the deterministic feedback loop.
- Keep `SKILL.md` lean. Put detail in `references/` and link to it.
- Comments should explain why, for agents and humans, not restate the code.
- No em dashes in generated documents.

## Development checks

Read the [architecture overview](docs/architecture.md) and run `npm run setup` on Node 20 or newer. For diagram work without PDF tools use `npm run setup -- --diagrams`. To run a focused test, use `npx tsx --test tests/unit/diagram-exports.test.ts`.

Run `npm run format` to apply formatting. Before submitting, run `npm run format:check`, `npm run typecheck`, `npm run check:skill` and `npm test`. PDF integration tests require TeX and Poppler. Check for zero skipped tests with the full toolchain. For distribution changes run `npm run package:skill` and `npm run test:install` with zip and unzip installed. The packaging script discovers files through Git.

## Pull requests

1. Fork, branch, make your change.
2. Verify: `npm run typecheck`, render `examples/diagrams/architecture/cache.spec.json`, audit it.
3. Describe what changed and why. Screenshots of diagrams help a lot.

## Reporting issues

Include the spec JSON or .tex snippet, the command you ran, and the output.
