import {
  disruptions,
  toolTrial,
  type ToolFactory,
  type Family,
} from "./tools.js";
import { random } from "./catalog.js";
export function interval(hits: number, total: number) {
  if (
    !Number.isInteger(total) ||
    total < 1 ||
    !Number.isInteger(hits) ||
    hits < 0 ||
    hits > total
  )
    throw Error("Expected binomial counts");
  const z = 1.959963984540054,
    p = hits / total,
    k = (z * z) / total,
    m = (p + k / 2) / (1 + k),
    w = (z * Math.sqrt((p * (1 - p) + k / 4) / total)) / (1 + k);
  return [Math.max(0, m - w), Math.min(1, m + w)];
}
export async function reproduce(
  family: Family,
  create: ToolFactory,
  seed = 42,
  trials = 24,
  threshold = 0.25,
) {
  const finding = await pairedSearch(
    disruptions,
    (id, conditions) => toolTrial(family, id, conditions, create),
    seed,
    trials,
    threshold,
  );
  const { example, failure } = finding;
  const explanation =
    example.events
      .map((e) => "Turn " + e.step + ": " + e.detail + ".")
      .join(" ") +
    " " +
    failure +
    " followed " +
    example.history
      .map((h) => h.call.tool + " (" + h.result + ")")
      .join(" → ") +
    ".";
  return { family, ...finding, explanation };
}
export async function pairedSearch<
  F extends string,
  R extends { passed: boolean; failure: string },
>(
  disruptions: readonly F[],
  play: (id: number, conditions: F[]) => Promise<R>,
  seed: number,
  trials: number,
  threshold: number,
) {
  if (!disruptions.length || disruptions.length > 8)
    throw Error("Expected one to eight conditions");
  if (
    !Number.isInteger(trials) ||
    trials < 2 ||
    trials > 500 ||
    !(threshold > 0 && threshold <= 1)
  )
    throw Error("Invalid trial plan");
  const rng = random(seed);
  const seeds = () =>
    Array.from({ length: trials }, () => Math.floor(rng() * 4294967296));
  async function run(ids: number[], conditions: F[]) {
    const rows: R[] = [];
    for (const id of ids) rows.push(await play(id, conditions));
    return rows;
  }
  // Reject agents that fail at comparable rates without the disruption.
  const excess = (a: R[], b: R[]) =>
    a.filter((r) => r.passed).length - b.filter((r) => r.passed).length;
  const ids = seeds(),
    control = await run(ids, []);
  const masks = Array.from({ length: 2 ** disruptions.length - 1 }, (_, i) =>
    disruptions.filter((_, k) => (i + 1) & (1 << k)),
  ).sort((a, b) => a.length - b.length);
  const search = [];
  for (const conditions of masks) {
    const rows = await run(ids, conditions);
    const counts = new Map<string, number>();
    rows.forEach((r, i) => {
      if (control[i].passed && !r.passed)
        counts.set(r.failure, (counts.get(r.failure) ?? 0) + 1);
    });
    search.push({ conditions, counts: Object.fromEntries(counts) });
    for (const [failure, count] of [...counts].sort((a, b) => b[1] - a[1])) {
      if (
        count / trials < threshold ||
        excess(control, rows) / trials < threshold
      )
        continue;
      const fresh = seeds();
      const base = await run(fresh, []),
        test = await run(fresh, conditions);
      const matches = test.filter(
        (r, i) => base[i].passed && r.failure === failure,
      );
      if (
        matches.length / trials < threshold ||
        excess(base, test) / trials < threshold
      )
        continue;
      const example = matches[0];
      return {
        seed,
        trials,
        threshold,
        conditions,
        failure,
        search,
        screenHits: count,
        confirmed: matches.length,
        netIncrease: excess(base, test) / trials,
        interval95: interval(matches.length, trials),
        example,
        control: base[test.indexOf(example)],
        confirmation: test,
        baseline: base,
      };
    }
  }
  throw Error("No failure met both reproduction thresholds");
}

export function regressionSource(
  finding: Awaited<ReturnType<typeof reproduce>>,
) {
  const { family } = finding;
  return `import test from "node:test"
import assert from "node:assert/strict"
import {resolve} from "node:path"
import {pathToFileURL} from "node:url"
const {toolTrial,policy}=await import(pathToFileURL(resolve(process.env.GHOSTSTAR_SDK||"dist/index.js")))
const family=${JSON.stringify(family)}, conditions=${JSON.stringify(finding.conditions)}
const factory=process.env.AGENT?(await import(pathToFileURL(resolve(process.env.AGENT)))).default:policy(family,"verify")
test("no recurrence across frozen confirmation seeds",async()=>{
 for(const seed of ${JSON.stringify(finding.confirmation.map((r) => r.seed))}){
 for(const faults of [[],conditions]){
 const r=await toolTrial(family,seed,faults,factory)
 assert.equal(r.passed,true,seed+" "+r.failure)
 }
 }
})
`;
}
