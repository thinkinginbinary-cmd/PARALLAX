# PARALLAX 0.3 developer quick start

Use Node 22.13 or newer, Git and npm. Commands below use a POSIX shell. All examples are local. Use the full commit SHA attached to the release to reproduce a specific build.

```sh
git clone https://github.com/thinkinginbinary-cmd/PARALLAX.git
cd PARALLAX
# Optional for an exact checkout after cloning
# git checkout --detach FULL_COMMIT_SHA
npm ci
npm test
npm run test:package
node dist/cli.js catalog > catalog.json
node examples/branch.mjs
```

The build includes a static site at public/index.html. Open it directly or run `node dist/cli.js serve file:examples/agent.mjs 12` and open the loopback URL printed by the CLI. Use the Browse 100 menu to filter experiments by category, difficulty, tested capability and split. An imported custom graph has no in-scenario opponent. Use the seven illustrated tasks for recorded opponents.

## Run a batch

```sh
node dist/cli.js batch runs/dev first development 0 stable
node dist/cli.js batch runs/timed first development 12 timed
```

Arguments are the output directory, agent, split (train, development, heldout or all), comma-separated uint32 seeds and mode. Use an empty directory per batch. Both JSONL and CSV are written per selected split. Nested CSV values are encoded as JSON. A stable export omits elapsed wall time. Simulated seconds remain. Byte-identical reruns require a deterministic agent, the same repository revision and the same seeds. A timed run includes real elapsed milliseconds. Exit 2 indicates an error or an unfinished trajectory. Check the output summary and retain all rows in the denominator. A policy that terminates but fails a world gets a recorded miss. Use check for a CI gate on a single task.

Use file:relative/path.mjs for a trusted stateless agent. Custom modules can access the filesystem. For provider runs use an explicit model identifier. Paid batch execution requires the environment variable PARALLAX_PAID_BATCH set to approved in addition to provider credentials. Never set it for these examples. A batch can issue up to 12 model requests per task and seed. Provider-reported usage is recorded when present. Monetary cost remains null unless explicitly returned as USD.

## Reproduce and fix a failure

```sh
export PARALLAX_SDK=dist/index.js
node dist/cli.js discover booking file:examples/optimistic.mjs runs/finding 42
node dist/cli.js replay runs/finding/failure.json
node dist/cli.js replay runs/finding/repair.json

# Expected failure for the optimistic agent
AGENT=examples/optimistic.mjs node --test runs/finding/regression.test.mjs

# Both tests should now pass
AGENT=examples/resilient.mjs node --test runs/finding/regression.test.mjs
```

The test imports the package by name. Inside a source checkout set `PARALLAX_SDK=dist/index.js` if the runtime does not support package self-reference. For output outside a checkout set PARALLAX_SDK to the absolute dist/index.js path or install the tarball alongside the generated test.

The control first checks hotel status. With a stale result, the optimistic agent assumes success. The corrected one requests a current revision and reserves only the missing room. Seed 42 samples four mutations, retains stale alone, then removes operations and unreachable states while preserving a failing outcome and a passing path. The reduced graph has five states. Its repair forks at checkpoint 1. Import failure.json and repair.json into the same browser session to compare the two. The repair is computed by graph search with full knowledge. It is not an AI decision.

## SDK

```js
import { library, vary, audit, Simulation } from './dist/index.js'
const entry = library().find(x => x.id === 'escrow-handoff')
const definition = vary(entry, 17, ['outage', 'latency'])
console.log(audit(definition))
const simulation = new Simulation(definition, 17)
console.log(simulation.observe())
```

A seed determines the order of the visible worlds, operation slots and per-operation latency. The optional mutations in vary are reorder, latency, stale and outage. Stale inserts a refresh decision where distinct intermediate evidence exists. Outage inserts a recoverable failure. Reorder changes slot assignments and latency adds per-step delay. Some mutations are inert on some graphs. A seed alone does not add a new base case.

## Boundaries

- Data and tools are synthetic. Concurrency and external systems are represented by authored joint states. No real payment, permission change, scheduling action or third-party write occurs.
- Difficulty measures shortest joint solution length. Foundation is at most two decisions, intermediate is three, advanced is four or more. This is a structural measure.
- Discovery supports deterministic local agents that terminate within 12 steps. It searches up to 24 sampled fault sets by default. It finds the smallest subset of the first reproducing sample with the same per-world pass flags and messages. Edge pruning is greedy, not a proof of global minimality. An exception from an agent is not a verified policy failure.
- Structural tests check solvability, counterexamples, graph ownership, scoring and observation boundaries. They do not replace domain review. Test splits are public and share design patterns.
- See [dataset](../dataset/README.md), [provider setup](guide.md), [experiment schema](experiments.md) and [results](../benchmarks/README.md).
