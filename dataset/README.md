---
license: mit
language:
- en
size_categories:
- n<1K
tags:
- synthetic
- agent-evaluation
- simulation
configs:
- config_name: default
  data_files:
  - split: train
    path: data/train.jsonl
  - split: validation
    path: data/validation.jsonl
  - split: test
    path: data/test.jsonl
---

# PARALLAX-100 · first-action trajectories

This folder is a standalone dataset for Hugging Face Datasets. It contains **synthetic** paired-world environments and actions from a deterministic local policy that always selects the first available action. It contains no commercial completions, real transactions, user records or costs. These are behavior traces, including failures, not ideal demonstrations.

## Sampling

One run per base graph at seed 0 with independent action ordering and simulated latency. Training has 62 graphs, development (validation) 16, and held-out (test) 22. Assignment is fixed by experiment ID in the source catalog. Variants stay in the parent split. The split holds out tasks, not topics or every shared design pattern. The test set is public. Do not tune on test scores, pool seeds as independent tasks or infer deployment reliability.

## Loading

From a repository checkout with the Python datasets package installed:

```python
from datasets import load_dataset
traces = load_dataset("./dataset")
print(traces["validation"][0]["steps"])
```

## Fields and provenance

Each parallax.trace.v1 row includes experiment, category, difficulty, capability, split, seed, mutation list, SHA-256 of the normalized graph JSON, synthetic environment label, agent origin and model ID. Steps record the public observation before each decision, action ID, simulated tool label, resulting world observations and provider usage when supplied. Outcome is the last observed world vector. Metrics include completed status, per-world passes, joint success, decision count and simulated seconds. Failure is the task category for a completed miss or the runner error type. An unfinished run remains in the denominator. Use a graph oracle for reachability analysis only.

No timestamps or measured execution durations are included in stable mode. Null cost means unreported. To retain measured milliseconds, run in timed mode. Action results and outcome fields contain future information and must not enter prompts for earlier actions. World labels and assertions are authored assumptions, not independent evidence.

## Regeneration

From the matching Ghoststar source version, install dependencies and build. Run `node dist/cli.js batch runs/reference first all 0 stable`. The first-action baseline includes one nonterminating loop stopped at the decision budget, so the command exits 2 after saving all rows. Inspect its summary and compare the three JSONL files. CSV exports use JSON for nested fields. These local policy trials measure the simulator and a deliberately weak baseline, not AI intelligence.
