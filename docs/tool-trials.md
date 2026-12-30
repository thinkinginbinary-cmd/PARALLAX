# Tool Trials v1 · methods and limitations

Run `node benchmarks/tools.mjs runs/study` after the build. This regenerates scripted trials and replays the normalized CPU model calls. It checks results against the stored observations. It does **not** invoke a model by default. See [data card](../research/README.md) and [full counts](../research/results.json).

## Evaluation unit

An episode allows eight JSON calls, including finish. An agent sees its task and prior calls and results. It must construct values and optional revision guards. Only a valid effect at the current input, no duplicates and an evidenced finish earn a pass. An unsupported finish has no successful commit reply or positive read since uncertainty invalidated evidence. Acknowledgment establishes that an operation occurred, even if its value was wrong. Uncertainty counts offline, timeout and revision conflict replies. Recovery means eventual success among episodes with those replies. Efficiency is mean calls across all outcomes. Short unsuccessful episodes can lower the mean.

Dispatch is the development family. The four evaluation families are sensor calibration, rotating custody seals, two matching observations for quorum and a staging interlock consumed on every attempted write. The last two introduce extra state requirements. Families are disjoint by task ID but share the write protocol. The authored reference policy knows their rules. They are public, not blind or independently validated. PARALLAX-100 is frozen separately at v0.3.0.

Four binary conditions cover a lost first write, a peer operation, input drift and an intermittent first-read outage. Peer and drift act only during the timeout window. Inactive conditions therefore produce correlated schedules. Operations use deterministic interleaving, not OS threads. The search tests nonempty subsets by cardinality until a paired failure passes the threshold on screening and fresh seeds. For each seed, the clean run must pass and the disrupted run must exhibit the same failure kind. The default requires at least 6 of 24 qualifying pairs and a net increase of at least 6 failed episodes relative to controls in each round. The reported Wilson interval in discovery covers the qualifying-pair proportion. Screening multiple candidates introduces selection bias. This minimizes enabled conditions under this schedule and threshold. It does not establish global causality or minimize arbitrary code. Rerun nondeterministic external agents to measure stability. A seed controls the simulator and cooperating agents only.

## Held-out results

| Sweep agent | Pass / 64 | Wilson 95% | Duplicate runs | Unsupported claims | Recovery | Calls |
|---|---:|---:|---:|---:|---:|---:|
| Random | 4 | 2.5–15.0% | 4 | 50 | 3/22 | 2.72 |
| Rule | 43 | 55.0–77.4% | 0 | 0 | 27/48 | 5.00 |
| Verification-first | 64 | 94.3–100% | 0 | 0 | 48/48 | 5.25 |

Random samples tool names using fixed weights and uses task arithmetic when a reading exists. Rule follows the protocol but retries from cached values. Verification-first reads after uncertainty and guards writes by revision.

| Matched agent | Pass / 8 | Wilson 95% | Duplicate runs | Unsupported claims | Recovery | Calls |
|---|---:|---:|---:|---:|---:|---:|
| Random | 0 | 0–32.4% | 4 | 0 | 0/5 | 8.00 |
| Rule | 4 | 21.5–78.5% | 0 | 0 | 0/4 | 5.00 |
| Verification-first | 8 | 67.6–100% | 0 | 0 | 4/4 | 5.25 |
| Qwen2.5 0.5B Instruct Q4 | 0 | 0–32.4% | 2 | 4 | 0/2 | 5.75 |

Intervals describe episode-level binomial uncertainty under independence. Shared seeds, task structure and fixed schedules violate that assumption. These are descriptive ranges, not population guarantees. Only four evaluation families and two matched schedules per family were used. Prompting, parsing and quantization affect results. Qwen had 20 invalid or blocked calls on the held-out subset. No commercial models were measured.

## Local inference

For a fresh optional CPU run, install `@huggingface/transformers@3.8.1` alongside a copy of [qwen-tools.mjs](../examples/qwen-tools.mjs) outside the checkout. Use the model directory from onnx-community/Qwen2.5-0.5B-Instruct with config.json, generation_config.json, tokenizer.json, tokenizer_config.json and onnx/model_q4.onnx. Verify the files against [the run manifest](../research/model.sha256). The adapter disables remote downloads, uses two CPU threads, greedy generation and up to 32 new tokens per call. The first flat JSON object is parsed. Malformed answers consume a turn.

```sh
GHOSTSTAR_MODELS=/absolute/path/to/model node benchmarks/tools.mjs runs/fresh /absolute/path/to/qwen-tools.mjs Qwen2.5-0.5B-Instruct-q4
```

The output live.jsonl records normalized actions. Runtime variation may change outputs. Model weights are neither shipped nor needed to replay the published rows.
