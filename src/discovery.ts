import {
  Simulation,
  define,
  evaluate,
  type Agent,
  type Experiment,
} from "./engine.js";
import {
  faults,
  random,
  solution,
  vary,
  type Entry,
  type Fault,
} from "./catalog.js";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
// Restrict a graph to the reachable subgraph after deleting one operation.
function omit(d: Experiment, id: string, index: number) {
  const copy = structuredClone(d);
  copy.nodes[id].actions.splice(index, 1);
  const reachable = new Set(["start"]);
  for (const k of reachable)
    for (const a of copy.nodes[k].actions) reachable.add(a.to);
  for (const k of Object.keys(copy.nodes))
    if (!reachable.has(k)) delete copy.nodes[k];
  try {
    return define(copy);
  } catch {
    return null;
  }
}
export function counterfactual(sim: Simulation) {
  const { experiment, actions } = sim.record();
  const states = ["start"];
  for (const a of actions)
    states.push(
      experiment.nodes[states.at(-1)!].actions.find((o) => o.id === a)!.to,
    );
  for (let k = actions.length - 1; k >= 0; k--) {
    const fix = solution(experiment, states[k]);
    if (!fix || fix[0] === actions[k]) continue;
    const branch = sim.fork(k);
    for (const id of fix) branch.step(id);
    if (branch.metrics().robust)
      return { checkpoint: k, repair: branch.record("graph oracle") };
  }
  throw Error("No passing counterfactual");
}
export async function discover(
  entry: Entry,
  create: () => Agent | Promise<Agent>,
  seed = 0,
  attempts = 24,
) {
  const rng = random(seed);
  const run = async (d: Experiment) =>
    Simulation.replay(
      (await evaluate(d, await create(), seed, "candidate", 12)).recording,
    );
  const control = await run(vary(entry, seed));
  if (!control.metrics().robust)
    throw Error("Baseline must pass before mutation search");
  for (let i = 0; i < attempts; i++) {
    const sampled = faults.filter(() => rng() < 0.65);
    if (!sampled.length) continue;
    const failed = await run(vary(entry, seed, sampled));
    if (failed.metrics().robust) continue;
    const signature = (s: Simulation) =>
      JSON.stringify(s.observe().worlds.map((w) => [w.pass, w.message]));
    const matches = async (d: Experiment) => {
      try {
        return signature(await run(d)) === signature(failed);
      } catch {
        return false;
      }
    };
    // Search all subsets by cardinality, keeping seed and failure signature fixed.
    let minimal = sampled;
    const subsets = Array.from({ length: 2 ** sampled.length }, (_, mask) =>
      sampled.filter((_, k) => mask & (1 << k)),
    ).sort((a, b) => a.length - b.length);
    for (const subset of subsets)
      if (await matches(vary(entry, seed, subset))) {
        minimal = subset;
        break;
      }
    let d = vary(entry, seed, minimal);
    const originalStates = Object.keys(d.nodes).length;
    // Keep a passing alternative and reproduce the failure after each reduction.
    prune: while (true) {
      for (const [id, n] of Object.entries(d.nodes)) {
        if (n.actions.length < 2) continue;
        for (let j = 0; j < n.actions.length; j++) {
          const smaller = omit(d, id, j);
          if (smaller && solution(smaller) && (await matches(smaller))) {
            d = smaller;
            continue prune;
          }
        }
      }
      break;
    }
    const reduced = await run(d);
    if (signature(reduced) !== signature(failed))
      throw Error("Failure did not reproduce");
    return {
      seed,
      attempt: i + 1,
      sampled,
      minimal,
      originalStates,
      reducedStates: Object.keys(d.nodes).length,
      control: control.record("candidate"),
      failure: reduced.record("candidate"),
      ...counterfactual(reduced),
    };
  }
  throw Error("No new failure in search budget");
}
export function saveDiscovery(
  dir: string,
  result: Awaited<ReturnType<typeof discover>>,
) {
  mkdirSync(dir, { recursive: true });
  for (const [file, value] of Object.entries({
    ...result,
    report: {
      ...result,
      control: undefined,
      failure: undefined,
      repair: undefined,
    },
    scenario: result.failure.experiment,
  })) {
    if (["scenario", "control", "failure", "repair", "report"].includes(file))
      writeFileSync(
        join(dir, file + ".json"),
        JSON.stringify(value, null, 2) + "\n",
      );
  }
  writeFileSync(
    join(dir, "regression.test.mjs"),
    `import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const {Simulation,evaluate}=await import(process.env.PARALLAX_SDK?pathToFileURL(resolve(process.env.PARALLAX_SDK)).href:'parallax-lab')
const read=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url),'utf8'))
test('counterexample and repair replay',()=>{
 assert.equal(Simulation.replay(read('failure')).metrics().robust,false)
 assert.equal(Simulation.replay(read('repair')).metrics().robust,true)
})
test('candidate handles minimized conditions',async()=>{
 assert.ok(process.env.AGENT,'Set AGENT to the candidate ESM file')
 const agent=(await import(pathToFileURL(resolve(process.env.AGENT)).href)).default
 const r=await evaluate(read('scenario'),agent,read('report').seed)
 assert.equal(r.metrics.robust,true)
})
`,
  );
}

import { pairedSearch } from "./reproduce.js";
export async function repeatGraph(
  entry: Entry,
  create: (seed: number) => Agent | Promise<Agent>,
  seed = 42,
  trials = 24,
  threshold = 0.25,
) {
  const finding = await pairedSearch(
    faults,
    async (id, conditions) => {
      const { recording, metrics } = await evaluate(
        vary(entry, id, conditions),
        await create(id),
        id,
        "candidate",
        12,
      );
      const failure = Simulation.replay(recording)
        .observe()
        .worlds.filter((w) => !w.pass)
        .map((w) => w.message)
        .sort()
        .join(" / ");
      return { seed: id, passed: metrics.robust, failure, recording };
    },
    seed,
    trials,
    threshold,
  );
  const failed = Simulation.replay(finding.example.recording);
  const explanations = {
    outage: "An operation became unavailable",
    reorder: "Operation slots reversed",
    stale: "A stale lookup required a fresh revision",
    latency: "Operations took longer",
  };
  const explanation =
    finding.conditions.map((k) => explanations[k]).join(". ") +
    ". " +
    finding.failure;
  return { ...finding, explanation, ...counterfactual(failed) };
}
export function saveRepeated(
  dir: string,
  result: Awaited<ReturnType<typeof repeatGraph>>,
) {
  mkdirSync(dir, { recursive: true });
  for (const [name, row] of Object.entries({
    report: result,
    failure: result.example.recording,
    control: result.control.recording,
    repair: result.repair,
  }))
    writeFileSync(join(dir, name + ".json"), JSON.stringify(row, null, 2));
  writeFileSync(
    join(dir, "regression.test.mjs"),
    `import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {resolve} from "node:path"
import {pathToFileURL} from "node:url"
const from=p=>import(pathToFileURL(resolve(p)))
const {evaluate,Simulation}=await from(process.env.PARALLAX_SDK||"dist/index.js")
const report=JSON.parse(readFileSync(new URL("report.json",import.meta.url)))
test("recordings reproduce the problem and the repair",()=>{
 assert.equal(Simulation.replay(report.example.recording).metrics().robust,false)
 assert.equal(Simulation.replay(report.repair).metrics().robust,true)
})
test("corrected agent passes frozen controls and disruptions",async()=>{
 assert.ok(process.env.AGENT,"Set AGENT to a local ESM agent path")
 const agent=await from(process.env.AGENT)
 for(const r of [...report.baseline,...report.confirmation]){
 const decide=agent.createAgent?await agent.createAgent(r.seed):agent.default
 const result=await evaluate(r.recording.experiment,decide,r.seed,"candidate",12)
 assert.ok(result.metrics.robust,"failure at seed "+r.seed)
 }
})
`,
  );
}
