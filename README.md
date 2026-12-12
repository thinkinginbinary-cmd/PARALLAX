# PARALLAX

**One observation. Two possible worlds. Can your agent make a decision that works in both?**

[Play the experiments](https://parallax-booking-lab-73.raheel-4364.chatgpt.site) · [SDK & CLI](docs/guide.md) · [Write an experiment](docs/experiments.md) · [Contribute](CONTRIBUTING.md) · [Roadmap](ROADMAP.md)

![Simulation checks](https://github.com/thinkinginbinary-cmd/PARALLAX/actions/workflows/ci.yml/badge.svg)

## The second courier

[Run failure discovery in your browser](https://parallax-booking-lab-73.raheel-4364.chatgpt.site/#discovery) · [Five-minute setup](docs/quickstart.md) · [Study and limitations](docs/tool-trials.md)

A dispatch times out. A second courier delivers the parcel before the first agent retries. **Which conditions caused a duplicate?** PARALLAX runs matched trials, removes unnecessary disruptions and generates a regression test for the correction.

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

A trace debugger can show the run you observed. PARALLAX lets you author the other histories consistent with that observation, apply one action to all of them, and check a separate assertion in every world. A result of 1/2 is a counterexample to the policy.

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

**Find a counterexample.** At seed 42, the booking agent succeeds under normal conditions but closes a reservation on a stale read. PARALLAX isolates that fault and generates a five-state case with a passing alternative. [Run the red and green tests](docs/quickstart.md#reproduce-and-fix-a-failure).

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

PARALLAX measures declared outcomes in finite-state graphs and synthetic tool protocols. A designer supplies the possible histories, available actions and pass conditions. A successful run only covers those cases. A live model can choose different actions on another invocation. There is no public model ranking or inferred production incident data.

[MIT](LICENSE) · Contributions welcome, especially experiments with a convincing wrong answer.
