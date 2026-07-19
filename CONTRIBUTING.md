# Contributing to Hyperlist

Thank you for helping make public datasets easier to maintain.

1. Open an issue before making a large behavioral or schema change.
2. Keep claim history, owner independence, and deterministic rebuilds intact.
3. Add tests for every scoring, finalization, moderation, or resolution change.
4. Run `npm run typecheck`, `npm test`, `npm run lint`, and `npm run build`.
5. Explain migrations and compatibility consequences in the pull request.

Resolution and incentive changes must increment their version, document their rationale, and include fixtures demonstrating old and new behavior. Never rewrite finalized ledger history to apply a new formula.
