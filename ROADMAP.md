# PARALLAX roadmap

## Implemented in 0.3.0

- [x] Cross-browser signed imports, including tamper rejection, and isolated clean package checks
- [x] 100 base experiments with searchable difficulty, category, capability and split metadata
- [x] Seeded operation and latency variants, environment mutations and graph-level validation
- [x] Batch evaluation, trace schema v1, JSONL and CSV, Hugging Face-compatible splits and dataset card
- [x] Replayable CPU MiniLM and first-action results with separate provenance
- [x] Failure search, minimization, counterfactuals, generated red and green regression tests
- [x] Developer quick start, package archive preparation and release notes

## Next work

1. Have independent reviewers audit the domain assumptions and author additional solutions where policies are underspecified. Separate challenge authors from evaluators before making comparative claims.
2. Add a private rotating test split and family-level holdouts. Keep the public 100 fixed and version graph hashes.
3. Extend discovery to intermittent faults and agents with external state. Record reproducibility frequencies before reducing stochastic failures.
4. Test on physical mobile devices. Browser sizes in CI are emulated.
5. External release decisions remain separate. Public GitHub publication of the draft, npm registry publication, Hugging Face hosting and paid model runs each require the appropriate authorization. No paid model scores are included.

See [CHANGELOG](CHANGELOG.md) for 0.1 and 0.2 history.
