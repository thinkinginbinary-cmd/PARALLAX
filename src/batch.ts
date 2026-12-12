import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Simulation, type Agent, type View } from "./engine.js";
import { vary, type Entry, type Fault } from "./catalog.js";
import type { Usage } from "./agents.js";
export type Origin =
  "local-policy" | "local-inference" | "external-provider" | "custom";
type Call = {
  observation: View;
  action: string | null;
  tool: string | null;
  result: View["worlds"] | null;
  usage: Usage[];
  elapsed_ms: number | null;
};
export interface BatchOptions {
  model: string;
  origin: Origin;
  seeds: number[];
  stable?: boolean;
  faults?: Fault[];
  limit?: number;
  create: (report: (u: Usage) => void) => Promise<Agent> | Agent;
}
export async function trajectory(
  item: Entry,
  seed: number,
  opts: BatchOptions,
) {
  const faults = opts.faults ?? [];
  const d = vary(item, seed, faults),
    s = new Simulation(d, seed);
  const calls: Call[] = [];
  let usage: Usage[] = [];
  const start = performance.now();
  const duration = (t: number) =>
    opts.stable ? null : Math.round((performance.now() - t) * 1000) / 1000;
  const agent = await opts.create((u) => usage.push(u));
  let error: string | null = null;
  while (!s.metrics().finished) {
    if (s.checkpoint >= (opts.limit ?? 12)) {
      error = "decision-budget";
      break;
    }
    usage = [];
    const observation = s.observe();
    const call: Call = {
      observation,
      action: null,
      tool: null,
      result: null,
      usage,
      elapsed_ms: null,
    };
    calls.push(call);
    const t = performance.now();
    try {
      const id = await agent(structuredClone(observation));
      const op = observation.actions.find((a) => a.id === id);
      if (!op) {
        error = "invalid-action";
        break;
      }
      call.action = id;
      call.tool = op.label;
      call.result = s.step(id).worlds;
    } catch {
      error = "agent-error";
      break;
    } finally {
      call.elapsed_ms = duration(t);
    }
  }
  const metrics = s.metrics();
  const costs = calls.flatMap((c) => c.usage.map((u) => u.costUSD));
  const cost =
    costs.length === calls.length && costs.every((n) => n !== null)
      ? costs.reduce<number>((a, b) => a + (b ?? 0), 0)
      : null;
  return {
    schema_version: "parallax.trace.v1",
    experiment: item.id,
    split: item.split,
    category: item.category,
    capability: item.capability,
    difficulty: item.difficulty,
    seed,
    mutations: [...faults],
    graph_sha256: createHash("sha256").update(JSON.stringify(d)).digest("hex"),
    environment: "synthetic",
    agent_origin: opts.origin,
    model_id: opts.model,
    steps: calls,
    outcome: s.observe().worlds,
    metrics,
    execution_ms: duration(start),
    cost_usd: cost,
    failure: error ?? (metrics.robust ? null : item.category),
  };
}
export type Trace = Awaited<ReturnType<typeof trajectory>>;
export async function batch(items: Entry[], opts: BatchOptions) {
  if (
    !opts.seeds.length ||
    !items.length ||
    new Set(opts.seeds).size !== opts.seeds.length
  )
    throw Error("Expected entries and unique seeds");
  const rows: Trace[] = [];
  for (const item of items)
    for (const seed of opts.seeds)
      rows.push(await trajectory(item, seed, opts));
  return rows;
}
function cell(value: unknown) {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return '"' + s.replaceAll('"', '""') + '"';
}
export function writeDataset(folder: string, rows: Trace[]) {
  if (!rows.length) throw Error("Empty dataset");
  mkdirSync(folder, { recursive: true });
  const names = { train: "train", development: "validation", heldout: "test" };
  for (const split of ["train", "development", "heldout"] as const) {
    const part = rows.filter((r) => r.split === split);
    if (!part.length) continue;
    const path = join(folder, names[split]);
    writeFileSync(
      path + ".jsonl",
      part.map((r) => JSON.stringify(r)).join("\n") + "\n",
    );
    writeFileSync(
      path + ".csv",
      [
        Object.keys(part[0]).join(","),
        ...part.map((r) => Object.values(r).map(cell).join(",")),
      ].join("\r\n") + "\r\n",
    );
  }
}
