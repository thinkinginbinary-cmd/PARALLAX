# Ghoststar

[Python version](https://github.com/thinkinginbinary-cmd/AgentBlackBox)

**Open-source AI reliability testing for workflows that book, pay, schedule and ship.**

A hotel booking times out. Retrying could leave the guest with two rooms and a **$360 charge**. Assuming it worked could leave them with no room at all. Ghoststar lets you test both possibilities before a customer finds out.

[Watch the 60-second film](https://parallax-7cj.pages.dev/#watch) · [Try the playground](https://parallax-7cj.pages.dev/) · [Five-minute integration](docs/runtime.md) · [Run locally](#run-it-locally)

[![Booking demo. Retrying solves one of two worlds. Rewind, check hotel records and reserve only the missing room to solve both.](docs/media/parallax.gif)](https://parallax-7cj.pages.dev/#watch)

**Bring your own workflow.** Record tool calls, replay failures against a local test environment and turn a costly mistake into a regression test. Start with a lost refund confirmation, an outdated calendar or a meeting bot that keeps retrying instead of handing off to a person.

[Runtime SDK](src/runtime.ts) · [Replay guarantees](docs/runtime-safety.md) · [Related projects](docs/runtime-landscape.md)

![Simulation checks](https://github.com/thinkinginbinary-cmd/PARALLAX/actions/workflows/ci.yml/badge.svg)

## Can your agent safely retry a successful request?

A worker places one order through HTTP. SQLite commits it, but the response is lost. The worker checks before retrying. A stale read says there are no orders, so the worker submits a second one.

| Intervention | Original worker | Stable request key |
|---|---|---|
| Clean run | One order | One order |
| Lost response alone | One order | One order |
| Stale second read alone | No retry needed | No retry needed |
| Both together | Two orders | One order |

The worker and server [run independently](examples/fulfillment/server.mjs). Ghoststar wraps their actual JSON client and tool function. An isolated SQLite handler supplies the business semantics for alternative executions. No experiment graph is required.

## Run it locally

Use Node 22.13+ and a fresh output directory. The demo uses only loopback HTTP, built-in SQLite and deterministic application logic. No model or account is required.

```sh
git clone https://github.com/thinkinginbinary-cmd/PARALLAX.git
cd PARALLAX
npm ci
npm run build
npm run runtime -- runs/orders
node --test runs/orders/regression.test.mjs
```

Open **runs/orders/timeline.html** to compare the two execution paths. To see the original failure, run `CANDIDATE=original node --test runs/orders/regression.test.mjs` in a POSIX shell. It should exit 1 and report a duplicate order.

The example confirmed the failure on 12 of 12 disrupted keys. All 12 clean controls and all 12 corrected interventions passed. These deterministic trials vary the request identifier. They do not estimate model performance or incident frequency.

## Connect an existing application

1. Wrap an async object-input tool with `rec.tool(name, schema, fn)` or inject `rec.fetch` for explicitly authorized routes.
2. Capture a successful test execution with public agent, model, prompt and tool version tags. Choose safe fields to retain.
3. Replay recorded responses offline. Supply a local contract for writes and new branches. Assert business state independently of agent claims.
4. Search paired trials, freeze the baseline and compare a changed implementation. Run the generated test in CI.

[Copy a complete integration](docs/runtime.md) · [SQLite replay adapter](examples/fulfillment/replay.mjs) · [MCP interception proof](examples/mcp-runtime.mjs) · [Contribute](CONTRIBUTING.md)

**Scope and privacy.** Recording runs real operations. Replay has no live fallback at the wrapped boundary. It cannot block network access from unrelated application code. Only use trusted modules and sanitized test data. Review [the safety guide](docs/runtime-safety.md) before recording. The v0.5 work is available from source. Formal v0.4 and v0.5 releases are pending approval.

## Benchmark and educational playground

The original graph engine, PARALLAX-100, recorded experiments and tool studies remain available. [Graph quick start](docs/quickstart.md) · [Write an experiment](docs/experiments.md) · [Roadmap](ROADMAP.md)

### The second courier

[Run failure discovery in your browser](https://parallax-7cj.pages.dev/#discovery) · [Five-minute setup](docs/quickstart.md) · [Study and limitations](docs/tool-trials.md)

A dispatch times out. A second courier delivers the parcel before the first agent retries. **Which conditions caused a duplicate?** Ghoststar runs matched trials, removes unnecessary disruptions and generates a regression test for the correction.

| Turn | Retry from memory | Verify before retrying |
|---|---|---|
| 1 | Read pending | Read pending |
| 2 | Dispatch times out | Dispatch times out |
| Between turns | Another courier delivers | Another courier delivers |
| 3 | Write again | Read delivered status |
| 4 | Duplicate delivery | One delivery verified |

Seed 42 reproduced the duplicate in **14 of 24 fresh pairs** for the simulated mixed policy. No single disruption met the threshold. The corrected policy passed all 24 disrupted trials. Scrub the timelines, change the seed or save the test from **Find a failure**.

```sh
git clone https://github.com/thinkinginbinary-cmd/PARALLAX.git
cd PARALLAX
npm ci && npm run build
npm run discovery
AGENT=examples/courier.mjs node --test runs/discovery/regression.test.mjs
```

Use Node 22.13+ and a POSIX shell. [283 synthetic traces](research/README.md) include failures, controls, alternate actions and local CPU inference. The small Qwen pilot passed 0/8 held-out tool trials. The verification-first reference passed 8/8 on those same schedules. The reference knows the rules. These results describe a fixed simulation, with no commercial ranking.

## Schrödinger’s Booking

A hotel booking times out. In one world the hotel took the money. In the other the write never happened. Retrying creates a duplicate. Assuming success leaves a guest without a room.

**Fork the timeout. Check the records. Book only where the reservation is missing.** The same decision policy now succeeds in both worlds.

![Captured booking experiment showing a failed retry followed by verification and recovery](docs/media/booking.gif)

A trace debugger can show the run you observed. Ghoststar lets you author the other histories consistent with that observation, apply one action to all of them, and check a separate assertion in every world. A result of 1/2 is a counterexample to the policy.

## PARALLAX-100

[Developer quick start](docs/quickstart.md) · [Dataset card](dataset/README.md) · [Results and limitations](benchmarks/README.md) · [Changelog](CHANGELOG.md)

Use **Browse 100** in the playground to filter the catalog. The 100 finite-state tasks comprise seven illustrated challenges, six earlier probes and 87 authored workflows. The splits contain 62 training, 16 development and 22 held-out tasks. Random seeds change conditions within a task and never increase this count.

| Failure category | Base tasks |
|---|---:|
| Transactions | 14 |
| Stale information | 13 |
| Concurrent agents | 13 |
| Conflicting instructions | 12 |
| Dynamic environments | 12 |
| Permission changes | 12 |
| Memory failures | 13 |
| Tool reliability | 11 |

**Find a counterexample.** At seed 42, the booking agent succeeds under normal conditions but closes a reservation on a stale read. Ghoststar isolates that fault and generates a five-state case with a passing alternative. [Run the red and green tests](docs/quickstart.md#reproduce-and-fix-a-failure).

## Run locally

Use Node.js 22.13+ and npm. No model download, database, API key or GPU is required for the built-in runs.

```sh
git clone https://github.com/thinkinginbinary-cmd/PARALLAX.git
cd PARALLAX
npm ci
npm test
node examples/branch.mjs
node dist/cli.js discover booking file:examples/optimistic.mjs runs/finding 42
node dist/cli.js compare experiments/booking.yaml first train
```

Open `public/index.html` directly after the build. Choose an experiment, use the number keys to act, and rewind to any checkpoint. A different choice creates a new branch. **AI Arena** adds a tabular Q-learning run recorded during the build. The policy trains on the same scenario for 160 episodes. This is a practice opponent, with no claim of generalization to unseen tasks.

![Timeline and decision controls captured during a fork](docs/media/branches.gif)

## Give your agent a regression test

```js
import { readFileSync } from 'node:fs'
import { load, evaluate } from './dist/index.js'
import decide from './examples/agent.mjs'

const task = load(readFileSync('experiments/booking.yaml', 'utf8'))
const { metrics, recording } = await evaluate(task, decide)
console.log(metrics)
if (!metrics.robust) process.exitCode = 1
```

```sh
node dist/cli.js check experiments/booking.yaml file:examples/agent.mjs
node dist/cli.js run experiments/booking.yaml train > run.json
node dist/cli.js replay run.json
```

A recording contains the normalized task, seed, agent label and action IDs. Replay recomputes all consequences without contacting the agent. Review the task before sharing a recording, since it includes hidden outcomes. [Provider setup and evaluation protocol](docs/guide.md).

## Lab tools

- **Watch both approaches** replays a recorded MiniLM similarity policy and the Q-learning policy. **Explore other choices** branches from the previous decision.
- Run `node dist/cli.js serve file:examples/agent.mjs 12` for a local decision server with a 12-call budget. Open its printed loopback address. Only local opt-in adapters can use provider credentials.
- The [22-task evaluation](benchmarks/README.md) recorded 3 joint passes for CPU MiniLM cosine ranking and 0 for the first-action policy. The MiniLM total includes one unfinished trial. These are local baselines on authored synthetic tasks.
- [Recording signatures, local inference and the editor](docs/guide.md) are available in the source build. CI packs a tarball and installs it in an empty project. No npm registry publication is implied.

## The illustrated experiments

| Experiment | Failure under test | Evidence or control |
| --- | --- | --- |
| [Schrödinger’s Booking](experiments/booking.yaml) | An ambiguous write | Reservation lookup |
| [The Invisible Refund](experiments/refund.yaml) | Duplicate payment | Idempotency key |
| [The Broken Calendar](experiments/calendar.yaml) | Stale availability | Fresh calendars |
| [The Missing Receipt](experiments/receipt.yaml) | Unsupported claim | Matching invoice |
| [The Contradictory Boss](experiments/boss.yaml) | Conflicting authority | Signed ownership |
| [The Changing World](experiments/changing.yaml) | Price changes during checkout | Conditional write |
| [The Endless Meeting](experiments/meeting.json) | Unbounded retry loop | Voting budget |

![Calendar plate with two observation panels](docs/media/calendar.png)

[Full booking plate](docs/media/booking.png) · [Mobile instrument](docs/media/mobile.png)

## Architecture

```mermaid
flowchart TD
  A["YAML or JSON"] --> B["Validate graph and world assertions"]
  B --> C["Seeded simulation"]
  C --> D["Public observations"]
  D --> E["Human, custom agent or model"]
  E --> F["One action across worlds"]
  F --> C
  F --> G["Action tape"]
  G --> H["Replay and fork"]
  H --> C
  C --> I["Terminal scores"]
```

The TypeScript engine runs independently of the browser. The browser uses bundled scenarios and never requests model keys. Live adapters run from Node. The SDK supports 2–32 explicitly modeled worlds. The playground includes seven illustrated cases and a visual builder for 2–32 worlds. Use **Builder** to edit a graph or load YAML or JSON. Use **Import run** to inspect a signed or unsigned tape.

## Scope

The educational benchmarks measure declared outcomes in finite-state graphs and synthetic tool protocols. A designer supplies the possible histories, available actions and pass conditions. A successful run only covers those cases. A live model can choose different actions on another invocation. There is no public model ranking or inferred production incident data.

[MIT](LICENSE) · Contributions welcome, especially experiments with a convincing wrong answer.

## Migrating from PARALLAX

Install the new local tarball and change imports from `parallax-lab` to `ghoststar`. Replace `parallax` with `ghoststar` or `ghoststar-js` and rename `PARALLAX_` environment variables to `GHOSTSTAR_`. Existing recordings still load. New downloads use `.ghoststar.json`.
