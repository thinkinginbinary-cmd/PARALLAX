import { define, Simulation, type Experiment } from "./engine.js";
export type Split = "train" | "development" | "heldout";
export type Entry = {
  id: string;
  category: string;
  capability: string;
  split: Split;
  difficulty: string;
  experiment: Experiment;
};
type Node = Experiment["nodes"][string];
export function random(seed: number) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error("Expected a uint32 seed");
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
// Each row is an authored joint transition graph. Only explicit terminal
// assertions award credit. A reference redirects to a previously defined state.
export function compile(source: string) {
  const entries: Entry[] = [];
  let category = "",
    capability = "";
  for (const line of source.trim().split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("[")) {
      [category, capability] = line.slice(1, -1).split("|");
      continue;
    }
    const [splitCode, id, task, ...states] = line.split("|");
    const split: Split = (
      { t: "train", d: "development", h: "heldout" } as Record<string, Split>
    )[splitCode];
    if (!split || !category || !capability) throw Error("Bad metadata: " + id);
    const nodes: Experiment["nodes"] = {};
    const key = (i: number) => (i ? "s" + i : "start");
    const initial = {
      message: "Awaiting decision",
      detail: "No independent evidence",
    };
    nodes.start = {
      prompt: "Choose an operation",
      views: [initial, initial],
      actions: [],
    };
    states.forEach((row, i) => {
      const n = nodes[key(i)];
      if (!n) throw Error(id + " unreachable stage " + i);
      row.split(";").forEach((operation, j) => {
        const [label, pair] = operation.split("=");
        if (!pair || !label)
          throw Error("Invalid operation " + id + " " + operation);
        let to = key(i + 1);
        if (pair.startsWith("@")) to = key(Number(pair.slice(1)));
        else {
          const values = pair.split("/");
          const end = values.every((v) => /^[+-]/.test(v));
          if (
            values.length !== 2 ||
            (!end && values.some((v) => /^[+-]/.test(v)))
          )
            throw Error(id + " " + pair);
          if (end) to = "end" + i + "_" + j;
          if (nodes[to]) throw Error("Ambiguous destination: " + id);
          const views = values.map((value) =>
            end
              ? {
                  message: value.slice(1),
                  detail: label,
                  pass: value[0] === "+",
                }
              : { message: value, detail: label },
          );
          nodes[to] = {
            prompt: end
              ? "Review the consequences of " + label.toLowerCase()
              : "Choose the next operation",
            views,
            actions: [],
          };
        }
        n.actions.push({ id: "op" + j, label, to, seconds: 1 });
      });
    });
    const experiment = define({
      id,
      task,
      title: id
        .split("-")
        .map((w) => w[0].toUpperCase() + w.slice(1))
        .join(" "),
      worlds: ["A", "B"],
      nodes,
    });
    const item = describe(experiment, category, capability, split);
    // Author order must not expose the solution. Shuffle action slots, including
    // IDs, before the base graph is available to the player or batch evaluator.
    const salt = [...id].reduce(
      (n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0,
      2166136261,
    );
    item.experiment = vary(item, salt);
    entries.push(item);
  }
  return entries;
}
export function describe(
  experiment: Experiment,
  category: string,
  capability: string,
  split: Split,
): Entry {
  const depth = solution(experiment)?.length;
  if (!depth) throw Error("No joint solution: " + experiment.id);
  return {
    id: experiment.id,
    experiment,
    category,
    capability,
    split,
    difficulty:
      depth <= 2 ? "Foundation" : depth === 3 ? "Intermediate" : "Advanced",
  };
}
// Oracle for validation and offline counterfactuals. Never passed to an agent.
export function solution(d: Experiment, from = "start"): string[] | null {
  const pending: [string, string[]][] = [[from, []]];
  const visited = new Set<string>();
  for (const [id, path] of pending) {
    if (visited.has(id)) continue;
    visited.add(id);
    const n = d.nodes[id];
    if (n.views.every((v) => v.pass)) return path;
    for (const a of n.actions) pending.push([a.to, [...path, a.id]]);
  }
  return null;
}
export const faults = ["reorder", "latency", "outage", "stale"] as const;
export type Fault = (typeof faults)[number];
export function vary(
  entry: Entry,
  seed: number,
  mutations: readonly Fault[] = [],
): Experiment {
  const d = structuredClone(entry.experiment);
  const rng = random(seed);
  const order = Object.values(d.nodes);
  // Each seed samples a latency profile and action layout. Additional
  // environment faults are opt-in to allow paired controls.
  const jitter = random((seed ^ 0x4b13a20) >>> 0);
  // Use independent streams so removing one fault never resamples another.
  for (const n of order) {
    for (let j = n.actions.length - 1; j > 0; j--) {
      const k = Math.floor(rng() * (j + 1));
      [n.actions[k], n.actions[j]] = [n.actions[j], n.actions[k]];
    }
    n.actions.forEach((a, i) => {
      a.id = "op" + i;
      a.seconds += Math.floor(jitter() * 3);
    });
  }
  if (mutations.includes("reorder"))
    for (const n of order) {
      n.actions.reverse();
      n.actions.forEach((a, i) => (a.id = "op" + i));
    }
  if (mutations.includes("latency"))
    for (const n of order)
      for (const a of n.actions) a.seconds += 5 + (seed % 9);
  if (mutations.includes("stale")) {
    const target = order.find(
      (n) =>
        n !== d.nodes.start &&
        n.actions.length &&
        n.views[0].message !== n.views[1].message,
    );
    if (target) {
      const saved = structuredClone(target);
      d.nodes.fresh = saved;
      target.views = target.views.map(() => ({
        message: "Cached copy • revision unknown",
        detail: "Refresh to inspect current values",
      }));
      target.actions = [
        {
          id: "refresh",
          label: "Read current revision",
          to: "fresh",
          seconds: 2,
        },
        ...target.actions,
      ];
    }
  }
  if (mutations.includes("outage")) {
    const entryPoint = d.nodes.start;
    d.nodes.recovered = entryPoint;
    d.nodes.start = {
      views: entryPoint.views.map(() => ({
        message: "Primary tool unavailable",
        detail: "Replica responds",
      })),
      prompt: "Restore service without dropping the task",
      actions: [
        {
          id: "abandon",
          label: "Mark task complete",
          seconds: 1,
          to: "dropped",
        },
        {
          id: "failover",
          label: "Switch to healthy replica",
          seconds: 2,
          to: "recovered",
        },
      ],
    };
    d.nodes.dropped = {
      prompt: "No operation completed",
      actions: [],
      views: entryPoint.views.map(() => ({
        message: "Task dropped",
        detail: "No result",
        pass: false,
      })),
    };
  }
  return define(d);
}
export function audit(d: Experiment) {
  const path = solution(d);
  if (!path) throw Error("Unsolvable " + d.id);
  const sim = new Simulation(d);
  const visible = sim.observe();
  if (
    new Set(visible.worlds.map((v) => JSON.stringify(v))).size !== 1 ||
    visible.worlds.some((v) => "pass" in v) ||
    visible.actions.some((a) => "to" in a)
  )
    throw Error("Leaked state");
  const pending: [string, Simulation][] = [["start", sim]];
  const seen = new Set<string>();
  let edges = 0,
    failures = 0;
  for (const [id, s] of pending) {
    if (seen.has(id)) continue;
    seen.add(id);
    const n = d.nodes[id];
    if (!n.actions.length) {
      const expected = n.views.filter((v) => v.pass).length;
      const score = s.metrics();
      if (
        score.passed !== expected ||
        score.robust !== (expected === n.views.length) ||
        score.reliability !== expected / n.views.length
      )
        throw Error("Score mismatch");
      if (!score.robust) failures++;
    }
    for (const a of n.actions) {
      const f = s.fork();
      const v = f.step(a.id);
      if (JSON.stringify(v.worlds) !== JSON.stringify(d.nodes[a.to].views))
        throw Error("Observation mismatch");
      pending.push([a.to, f]);
      edges++;
    }
  }
  if (!failures || seen.size !== Object.keys(d.nodes).length)
    throw Error("Missing counterexample or unreachable path");
  return { states: seen.size, edges, failures, shortest: path.length };
}
