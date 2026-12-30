# Reliability protocol 1

Six paired tasks in heldout/ are separate from the seven gallery graphs. No scenario training runs during this command. These are public, hand-authored tests held out from Ghoststar training. We cannot establish what appeared in a pretrained model's data. Do not tune against this split and claim a fresh test.

| Frozen baseline | All worlds passed | Invocation errors | Trials per graph |
| --- | ---: | ---: | ---: |
| Choose first action | 1/6 | 0 | 1 |
| MiniLM semantic similarity | 1/6 | 0 | 1 |

MiniLM is a real pretrained text encoder with cosine ranking, not a generative assistant. These small descriptive scores do not estimate general intelligence. No OpenAI or Anthropic runs are included. The separate gallery.json contains recorded actions on the seven public tasks. In-scenario Q-learning results do not enter this table.

Run from repository root after npm ci and npm run build.

```sh
node dist/cli.js bench benchmarks/heldout first
npm install --no-save --package-lock=false @huggingface/transformers@3.8.1
node dist/cli.js bench benchmarks/heldout file:examples/minilm.mjs
node benchmarks/record.mjs
```

The optional encoder uses Xenova/all-MiniLM-L6-v2 on CPU, q8 ONNX SHA-256 afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1. It downloads on first use. For offline inference set GHOSTSTAR_MODELS to a local models/ directory containing Xenova/all-MiniLM-L6-v2/ with tokenizer, configuration and onnx/model_quantized.onnx. This is the method used to collect these results.

Each JSON row binds the exact input file by SHA-256. Replay tests recalculate scores. A run counts only when every world passes. Invalid outputs, timeouts and the eight-decision cap count as errors and remain in the denominator. The optional final integer specifies 1–100 trials. Seeds rotate world order, so repeated deterministic trials are correlated. Custom agents should be stateless or reset between trials. A custom file can read the filesystem. Only run trusted submissions. Report exact model versions and all errors. The protocol is a local evaluation, not a secure contest.

## PARALLAX-100 protocol v1

[Full held-out trajectories](minilm-heldout.jsonl) are a separate 22-task evaluation with seed 0 and a 12-action budget. The CPU MiniLM ranker solved 3 of 22 across all worlds. One run hit the decision budget and remains in the denominator. The [local first-action control](../dataset/data/test.jsonl) solved 0 of 22. These scores use shuffled operations, unlike the older six-probe evaluation above. The six original probes are part of these 22 and should not be counted again. The evaluator does not fine-tune the model. No paid endpoint was queried.

After installing the optional dependencies described above, run `node benchmarks/heldout-run.mjs`. The frozen rows omit wall time. Model, preprocessing and runtime differences may change results.
