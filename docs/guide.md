# SDK, recordings and evaluation

## Install from source

Run `npm ci && npm run build` in the repository with Node 22+. The build emits TypeScript declarations and ESM in dist plus an offline site in public. Open public/index.html. To consume a local build from another Node project, run `npm pack` in PARALLAX and install the generated tarball with npm. Import from `parallax-lab` after that install. No registry release is required.

## Operate the simulation

```ts
import {Simulation, load, type Agent, evaluate} from 'parallax-lab'
import {readFileSync} from 'node:fs'

const d = load(readFileSync('experiments/booking.yaml','utf8'))
const s = new Simulation(d, 1)
const checkpoint = s.checkpoint
s.step('retry')
const other = s.fork(checkpoint)
other.step('verify')
other.step('fix')
const tape = other.record('verified-policy')
const replay = Simulation.replay(JSON.parse(JSON.stringify(tape)))
console.log(s.metrics(), replay.metrics())
s.rewind(checkpoint)
const decide: Agent = view => view.actions[0].id
console.log(await evaluate(d, decide, 1, 'first'))
```

Use `define(object)` for JavaScript objects or `load(text)` for YAML and JSON. Both validate the graph. The constructor validates again to keep a private snapshot. Checkpoints are zero-based action counts. Fork before rewinding if you want to retain later steps. Rewind truncates a branch. Browser edits to past checkpoints automatically fork.

An agent receives a detached View with task, prompt, elapsed time, world observations, action history and legal choices. Return one action ID synchronously or as a promise. Agents never receive the graph through this interface. Custom modules are trusted local code with normal Node privileges. Do not execute modules supplied by untrusted users. The CLI imports a default ESM export from a path relative to the working directory.

## Command line

```sh
node dist/cli.js --help
node dist/cli.js run experiments/booking.yaml file:examples/agent.mjs > run.json
node dist/cli.js replay run.json
PARALLAX_SEED=1 node dist/cli.js compare experiments/refund.yaml first train
node dist/cli.js check experiments/meeting.json train
```

| Command | Output |
|---|---|
| run | One version-1 JSON tape, directly shareable |
| replay | Final observation and computed metrics, no credentials |
| compare | Array of recordings with metrics on one definition and seed |
| check | Metrics and exit code 0 for all worlds passing, 1 for an unsuccessful completed run |
| Invalid action, budget, input or provider error | Exit code 2. A failed invocation produces no benchmark score. |

The default agent is train. First always selects the first available action. Train learns a tabular policy with deterministic exploration on the evaluation graph and rewards a joint pass. Its public observation key sorts worlds and omits history and clock, so a custom task requiring memory may defeat it. The comparison command evaluates agents sequentially to bound memory use.

## Live providers

Supply OPENAI_API_KEY or ANTHROPIC_API_KEY in the process environment through your secret manager. Set OPENAI_MODEL and ANTHROPIC_MODEL to model IDs available on those accounts, then run in a POSIX shell.

```sh
node dist/cli.js compare experiments/booking.yaml "openai:$OPENAI_MODEL" "anthropic:$ANTHROPIC_MODEL" > comparison.json
node dist/cli.js run experiments/booking.yaml "openai:$OPENAI_MODEL" > model.json
```

The OpenAI adapter uses Chat Completions and the Anthropic adapter uses Messages. Each decision sends the current observation, including task text and prior action IDs. Use synthetic data. Each request can incur charges, times out after 45 seconds and has no automatic retries. Use a model that supports plain text replies. A response must be a single valid action ID. Refusals, tool requests, unexpected formats and HTTP errors abort the evaluation. The adapters have mocked protocol tests. No paid model calls or live model results are included.

For a new provider, implement Agent and pass it to evaluate. Use a fresh policy instance per run for stateful agents. See [agents.ts](../src/agents.ts) and [agent.mjs](../examples/agent.mjs).

## Interpret results

Reliability is passed worlds divided by total worlds at termination. Robust means every world passed. Unfinished runs have null reliability. Decisions counts actions and seconds is simulated time, independent of inference latency. Never aggregate only the successful provider calls. Report errors, sample sizes, model versions, graph revision, seed, prompt changes and budget alongside scores. Do not treat reordered worlds as independent trials.

A tape includes version, normalized experiment, seed, actions and a user-supplied agent name. It stores neither raw prompts from a provider nor credentials. Scenario content and labels may themselves be sensitive. Unsigned tapes carry no proof of origin. Replaying a tape validates the action path and rescoring, not the claimed model identity. Re-querying a remote model is not deterministic.

## Playground

Choose an experiment and use number keys 1–4, or tap an action. Play pauses on a second click. Rewind, scrub or select a logged step. Acting from an earlier step creates a branch. Select a path to inspect the shared history. Compare runs scores complete timelines even when the playback cursor is earlier. AI Arena adds a recorded training baseline. It runs locally with no registration.

Export saves the selected path up to the cursor. Import a single version-1 tape to inspect a model run. Matching seed and experiment retain the current session, while a different seed or experiment starts a fresh session. Export before resetting or leaving. All browser state is in memory.

## Builder and live decisions

The visual editor starts with a copy of the active task. Change prompts, add states and worlds, connect actions, and mark each terminal world as pass or fail. **Form / source** switches between fields and YAML or JSON. Save JSON before reloading. **Run experiment** validates the graph and opens it in the generic instrument.

Run `node dist/cli.js serve file:examples/agent.mjs 12` and visit the printed URL. The Ask control submits one decision per click. The same command accepts `file:examples/minilm.mjs` with the [optional CPU dependencies](../benchmarks/README.md). OpenAI and Anthropic adapters also work with serve. These require explicit configuration and incur charges. No external provider is required for this guide.

## Sign and verify

Run the following in a private working directory with the CLI installed. Store private keys outside the repository. Key files are unencrypted. Distribute the public key independently.

```sh
parallax keygen signer
parallax sign run.json signer.key > signed.json
parallax verify signed.json signer.pub
```

The browser prompts for the public key value when loading a signed file. Verification covers the original tape, including the graph and agent label. It cannot prove that a named model actually generated the decisions. Edited branches and exports are unsigned until explicitly signed again.
