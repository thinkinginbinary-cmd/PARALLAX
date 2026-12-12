import { z } from "zod";
import { pairedSearch } from "./reproduce.js";
import {
  parseTrace,
  runtimeVersions,
  runtimeChange,
  type RuntimeTrace,
  type Versions,
  type Change,
} from "./runtime.js";
import { isDeepStrictEqual } from "node:util";

// Suggest hypotheses from observed operations. The caller supplies state semantics.
export function candidateChanges(input: RuntimeTrace) {
  const tape = parseTrace(input);
  const candidates: Change[] = [];
  const seen = new Set<string>();
  for (const e of tape.events) {
    if (e.kind !== "http" || e.error || seen.has(e.name)) continue;
    seen.add(e.name);
    const p = e.result as { status: number; body: unknown };
    if (!p || !(p.status >= 200 && p.status < 300)) continue;
    if (["POST", "PATCH", "DELETE", "PUT"].includes(e.method!))
      candidates.push({ name: e.name, effect: "lost" });
    if (
      e.method === "GET" &&
      p.body != null &&
      !JSON.stringify(p.body).includes("[redacted]")
    ) {
      candidates.push({
        name: e.name,
        effect: "stale",
        at: 2,
        value: p.body as Change["value"],
      });
    }
  }
  return candidates;
}
export type RuntimeOutcome = {
  passed: boolean;
  failure: string;
  steps: string[];
};
export type RuntimeCase = { seed: number; changes: Change[] };
export type RuntimeVariant = {
  versions: Versions;
  run: (plan: RuntimeCase) => Promise<RuntimeOutcome>;
};
async function trial(variant: RuntimeVariant, plan: RuntimeCase) {
  const outcome = await variant.run(structuredClone(plan));
  if (
    typeof outcome.passed !== "boolean" ||
    typeof outcome.failure !== "string" ||
    outcome.passed === Boolean(outcome.failure) ||
    !Array.isArray(outcome.steps) ||
    outcome.steps.some((s) => typeof s !== "string")
  )
    throw Error("Invalid runtime verdict");
  return {
    ...plan,
    passed: outcome.passed,
    failure: outcome.failure,
    steps: [...outcome.steps],
  };
}
export async function discoverRuntime(
  trace: RuntimeTrace,
  variant: RuntimeVariant,
  options: {
    candidates?: Change[];
    seed?: number;
    trials?: number;
    threshold?: number;
  } = {},
) {
  const tape = parseTrace(trace);
  const changes = options.candidates ?? candidateChanges(tape);
  const labels = changes.map(
    (c) => c.name + "/" + c.effect + "/" + (c.at ?? 1),
  );
  if (
    new Set(labels).size !== labels.length ||
    changes.some((c) => !tape.events.some((e) => e.name === c.name))
  )
    throw Error("Unbound or duplicate condition");
  const result = await pairedSearch(
    labels,
    (seed, selected) =>
      trial(variant, {
        seed,
        changes: selected.map((label) => changes[labels.indexOf(label)]),
      }),
    options.seed ?? 42,
    options.trials ?? 12,
    options.threshold ?? 0.5,
  );
  return {
    ...result,
    versions: variant.versions,
    plans: [...result.baseline, ...result.confirmation].map(
      ({ seed, changes }) => ({ seed, changes }),
    ),
  };
}
const snapshotSchema = z
  .object({
    format: z.literal("parallax.baseline.v1"),
    versions: runtimeVersions,
    rows: z
      .array(
        z
          .object({
            seed: z.number().int().min(0).max(0xffffffff),
            changes: z.array(runtimeChange),
            steps: z.array(z.string()),
            passed: z.boolean(),
            failure: z.string(),
          })
          .strict()
          .refine((r) => r.passed === !r.failure),
      )
      .min(1),
  })
  .strict();
export async function freezeRuntime(
  plans: RuntimeCase[],
  baseline: RuntimeVariant,
) {
  const rows = [];
  for (const plan of plans) rows.push(await trial(baseline, plan));
  return snapshotSchema.parse({
    format: "parallax.baseline.v1",
    versions: baseline.versions,
    rows,
  });
}
export async function compareRuntime(
  plans: RuntimeCase[],
  baseline: RuntimeVariant,
  candidate: RuntimeVariant,
) {
  return compareFrozen(await freezeRuntime(plans, baseline), candidate);
}
export async function compareFrozen(
  snapshot: unknown,
  candidate: RuntimeVariant,
) {
  const baseline = snapshotSchema.parse(snapshot);
  const versions = runtimeVersions.parse(candidate.versions);
  const rows: {
    status: string;
    before: RuntimeCase & RuntimeOutcome;
    after: RuntimeCase & RuntimeOutcome;
  }[] = [];
  for (const before of baseline.rows) {
    const after = await trial(candidate, {
      seed: before.seed,
      changes: before.changes,
    });
    const status =
      before.passed && !after.passed
        ? "introduced"
        : !before.passed && after.passed
          ? "resolved"
          : before.failure !== after.failure ||
              !isDeepStrictEqual(before.steps, after.steps)
            ? "changed"
            : "unchanged";
    rows.push({ status, before, after });
  }
  const count = (key: string) => rows.filter((r) => r.status === key).length;
  return {
    baseline: baseline.versions,
    candidate: versions,
    introduced: count("introduced"),
    resolved: count("resolved"),
    changed: count("changed"),
    unchanged: count("unchanged"),
    rows,
  };
}
// A generated test contains data only. The harness is a trusted local module
// selected at test time, never code or an import path supplied by a recording.
export function runtimeRegression(plans: RuntimeCase[]) {
  if (!plans.length) throw Error("Empty regression");
  return `import test from "node:test"
import assert from "node:assert/strict"
import {variant} from "./harness.mjs"
const plans=${JSON.stringify(plans)}
test("application invariants on recorded controls and disruptions",async()=>{
 const subject=variant(process.env.CANDIDATE||"fixed")
 for(const plan of plans){
 const result=await subject.run(plan)
 assert.equal(result.passed,true,plan.seed+" "+result.failure)
 }
})
`;
}
