# Runtime integration in five minutes

Use Node 22.13+ and npm. The SDK targets Node applications with injectable async tools or Fetch-compatible JSON clients. No daemon, proxy, account, external database or provider credentials are required. Use fictional identifiers and a test tenant. Recording executes real operations.

## 1. Run the independent application

From the repository root after `npm ci && npm run build`, use a POSIX shell.

```sh
mkdir -p runs
node examples/fulfillment/server.mjs runs/worker.sqlite
node examples/fulfillment/server.mjs runs/worker.sqlite
```

The first run creates one order. The second reopens SQLite and finds that order. [The worker](../examples/fulfillment/app.mjs) and [HTTP service](../examples/fulfillment/server.mjs) import only Node built-ins. They can run together outside this checkout. This is a standalone reference application built for the integration, with deterministic decision logic. It does not represent a production incident or a live LLM.

## 2. Add a recorder at a dependency boundary

The following is a complete ES module example. Save it as runs/capture.mjs and execute `node runs/capture.mjs` from the repository root. The existing worker accepts a client, so only the composition code changes.

```js
import { recordRuntime, saveTrace, loadTrace, replayRuntime } from '../dist/index.js'
import { start } from '../examples/fulfillment/server.mjs'
import { client, worker } from '../examples/fulfillment/app.mjs'

const service = await start(':memory:')
const routes = ['GET','POST'].map(method => ({
  method, name: method === 'GET' ? 'lookup' : 'place',
  url: service.origin + '/orders'
}))
const rec = recordRuntime({
  versions: { agent:'worker-v1', model:'local-rule-v1', prompt:'none', tools:'orders-v1' },
  routes, fields:['requestKey','count','accepted','type','properties','run','status'],
  redact: path => path.includes('customer')
})
try {
  const existing = worker(client(service.origin, rec.fetch))
  const run = rec.tool('fulfill', {
    type:'object', properties:{run:{type:'integer'}}
  }, async input => ({status: await existing(input)}))
  await run({run:42})
  saveTrace('runs/orders.trace.json', rec.trace())
} finally {
  await service.close()
}

const tape = loadTrace('runs/orders.trace.json')
const offline = replayRuntime(tape)
console.log(await offline.tool('fulfill')({run:42}))
offline.assertConsumed()
```

For an existing app, wrap an object-input tool with `rec.tool(name, schema, existingFunction)`. Bind methods that use this. Inject `rec.fetch` in place of fetch for authorized JSON requests. Both wrappers are async. Use stable public operation names, schema field names and version tags. The same wrapped tool can call the injected HTTP client. Nested calls retain parent IDs.

For a different project, build the checkout, run `npm pack --ignore-scripts`, then install the resulting local tarball in the target project with `npm install /absolute/path/parallax-lab-0.5.0.tgz`. Import from `parallax-lab`. The release has not been published to npm.

## 3. Discover and replay an application failure

```sh
npm run runtime -- runs/orders-v1
CANDIDATE=original node --test runs/orders-v1/regression.test.mjs  # expected exit 1
CANDIDATE=fixed node --test runs/orders-v1/regression.test.mjs     # expected exit 0
```

Use a fresh directory for each recording. Open runs/orders-v1/timeline.html locally. Its two columns use the actual step logs from a matched intervention. The directory also contains the persisted database, trace.json, discovery.json, baseline.json, comparison.json, harness.mjs and the generated test. Keep the test, harness and trace together at the same relative path to the checkout. The test uses only the local replay harness. It never starts the HTTP server.

The recorder captures an empty lookup and a successful write. [candidateChanges](../src/runtime-study.ts) proposes losing the write reply and serving the original lookup result on a second read. A read fault alone is dormant on this successful path. A lost reply alone causes a fresh lookup that sees the committed row. Together they cause a verifying worker to submit a second request with a fresh key. The fix reuses the logical key. SQLite enforces uniqueness.

The [replay adapter](../examples/fulfillment/replay.mjs) selects the HTTP boundary, maps recorded operations to the same trusted local handler and opens a new in-memory SQLite database per trial. It counts rows independently of the API reply. The original trace alone cannot establish duplicate effects.

The shared paired search tries nonempty subsets by increasing size, up to eight candidate conditions. Supply a narrower candidates array for a larger recording. Defaults use 12 screening pairs, a 50% qualifying-pair and excess-failure threshold, then 12 fresh confirmation pairs. The failure label must recur. The example varies the order key by seed. These are deterministic checks of one mechanism, not independent evidence of real-world failure prevalence. A stochastic agent should initialize its own RNG from the supplied seed and reset state per trial. Uncontrolled sampling can still change results. The selected subset is minimal among qualifying tested combinations under this plan.

## 4. Integrate your own assertions and versions

Implement a RuntimeVariant with public versions and an async run({seed, changes}) method. Build fresh state and inject replayRuntime(tape, {routes, boundary:'http', changes, sandbox}).fetch. Return {passed, failure, steps} using a stable empty failure string on success and a short category on failure. Let harness exceptions propagate. Grade domain state independently, for example by counting committed rows. Do not infer successful business effects from a status code.

Use `discoverRuntime(trace, variant, { candidates, seed, trials, threshold })` for new failure search. Use `runtimeRegression(finding.plans)` for Node test source. Supply a trusted sibling harness.mjs exporting variant(name), as shown in [demo.mjs](../examples/fulfillment/demo.mjs). The harness owns application setup. The trace never supplies executable code.

For a prompt or tool revision, change the actual implementation selected by run and update its version tags. A tag alone cannot change a decision. Freeze before editing the agent, then compare without having to import the prior implementation.

```js
import { freezeRuntime, compareFrozen } from 'parallax-lab'
import { readFileSync, writeFileSync } from 'node:fs'

// Before editing, use the same plans for clean and disrupted trials.
const baseline = await freezeRuntime(finding.plans, oldVariant)
writeFileSync('baseline.json', JSON.stringify(baseline), {flag:'wx', mode:0o600})

// After editing, load the saved outcomes and rerun only the new variant.
const report = await compareFrozen(
  JSON.parse(readFileSync('baseline.json','utf8')), newVariant
)
if (report.introduced) process.exitCode = 1
```

The report pairs rows by the original plan. A new failure is introduced. A previously failing case that passes is resolved. With unchanged pass status, changed steps or failure labels count as changed. Other rows are unchanged. These are observed differences. Changing multiple version tags together does not identify a single cause. The SDK does not capture model weights or infer hidden prompt changes. Use local fixtures or explicitly approved inference when rerunning the application.

## 5. MCP proof and CI

```sh
npm run runtime:mcp -- runs/inventory.trace.json
```

The [MCP example](../examples/mcp-runtime.mjs) uses the official SDK as a development dependency. The in-memory transport connects a real client and server. Discovery and one tool call are captured, both ends close, and replay removes content from a response. The unchecked consumer claims availability. The corrected one defers. This demonstrates one list page and one JSON tool. It does not implement a transparent MCP proxy, remote authentication, resources, streaming or pagination.

[The repository CI](../.github/workflows/ci.yml) already runs the [generated red and green checks](../tests/fulfillment.test.mjs) through npm test. A focused GitHub Actions job for this checkout can use the following workflow.

```yaml
name: Order recovery
on: [pull_request]
permissions:
  contents: read
jobs:
  replay:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - uses: actions/setup-node@v5
        with:
          node-version: 22
      - run: npm ci
      - run: npm run build
      - run: npm run runtime -- runs/orders-ci
      - run: node --test runs/orders-ci/regression.test.mjs
        env:
          CANDIDATE: fixed
```

The capture step above is for the bundled loopback fixture only. For an application CI gate, generate and review sanitized fixtures first. Run only the generated regression against a trusted offline harness in CI. Never provide production credentials to pull request workflows.

See [recording and replay guarantees](runtime-safety.md) and [related projects](runtime-landscape.md).
