---
license: mit
language: [en]
size_categories: [n<1K]
tags: [synthetic, agent-evaluation]
configs:
- config_name: sweep
  default: true
  data_files:
  - split: validation
    path: development.jsonl
  - split: test
    path: heldout.jsonl
- config_name: matched
  data_files:
  - split: test
    path: [paired.jsonl, qwen.jsonl]
- config_name: discovery
  data_files:
  - split: test
    path: counterfactual.jsonl
---

# Ghoststar Tool Trials v1

283 synthetic trajectories, MIT. No user prompts, raw model text, credentials or real side effects. No weights are included. Model licensing remains separate. Use for regression, behavior analysis and failure reproduction. Failing traces are negative examples. No training split is provided.

- Sweep contains 240 scripted trials. Dispatch is development. Calibration, custody, quorum and interlock are public family holdouts. Each agent encounters each of the 16 schedules per family once. Seeds come from the same PRNG stream starting at 9017 for each family. These tasks are separate from PARALLAX-100.
- Matched contains 30 scripted and 10 CPU Qwen runs across the same five families. Seed 1000 uses no disruptions and 1001 enables all. Filter out dispatch for held-out results. Only this matched subset supports direct model comparison.
- Discovery contains three linked rows for one seed in order. The mixed policy passes the clean control and fails under a minimized timeout plus courier interleaving. Verification-first takes the alternate branch in the same disrupted world. Exclude these selected examples from performance estimates.

Each parallax.tools.v1 row records agent, family, seed, enabled conditions, task, ordered history (normalized tool calls, results and optional readings), simulator-only events and final state, failure, passed, unsupported, duplicates, uncertain, errors, steps and recovered. Missing arguments or readings may appear as null after columnar conversion. Hidden fields belong to the evaluator. Supply agents only the task and preceding history. Invalid outputs are normalized to an invalid tool. See results.json and docs/tool-trials.md in the source repository for interpretation. Rebuild with npm ci, npm run build and node benchmarks/tools.mjs runs/study from the repository root.
