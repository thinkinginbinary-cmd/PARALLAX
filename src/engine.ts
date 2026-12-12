import { z } from "zod";
const key = z
  .string()
  .regex(/^[a-z][a-z0-9_-]{0,40}$/)
  .refine((k) => k !== "constructor");
const text = z.string().min(1).max(500);
const action = z.strictObject({
  id: key,
  label: text,
  to: key,
  seconds: z.number().int().positive().max(86400).default(1),
});
const observation = z.strictObject({
  message: text,
  detail: text,
  count: z.number().int().min(0).optional(),
  pass: z.boolean().optional(),
});
const node = z.strictObject({
  prompt: text,
  views: z.array(observation),
  actions: z.array(action).max(12),
});
const schema = z.strictObject({
  id: key,
  title: text,
  task: text,
  worlds: z.array(text).min(2).max(32),
  startSeconds: z.number().int().nonnegative().max(86400).default(0),
  nodes: z.record(key, node),
});
export type Experiment = z.output<typeof schema>;
export function define(data: unknown): Experiment {
  const d = schema.parse(data);
  if (!Object.hasOwn(d.nodes, "start")) throw Error("Missing start");
  const visited = new Set<string>();
  const queue = ["start"];
  while (queue.length) {
    const id = queue.pop()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const n = d.nodes[id];
    if (!n) throw Error("Unknown transition " + id);
    if (n.views.length !== d.worlds.length) throw Error("World count at " + id);
    if (
      id === "start" &&
      (!n.actions.length ||
        new Set(n.views.map((v) => JSON.stringify(v))).size > 1)
    )
      throw Error("Initial observations must match");
    if (new Set(n.actions.map((a) => a.id)).size !== n.actions.length)
      throw Error("Duplicate action");
    if (
      n.views.some((v) => (v.pass === undefined) !== Boolean(n.actions.length))
    )
      throw Error("Only terminal views require pass");
    queue.push(...n.actions.map((a) => a.to));
  }
  if (visited.size !== Object.keys(d.nodes).length)
    throw Error("Unreachable node");
  // Traverse the reverse graph once, including cycles with a reachable exit.
  const reverse = new Map<string, string[]>();
  const exits = new Set<string>();
  for (const id of visited) {
    const edges = d.nodes[id].actions;
    if (!edges.length) exits.add(id);
    for (const { to } of edges) {
      if (!reverse.has(to)) reverse.set(to, []);
      reverse.get(to)!.push(id);
    }
  }
  for (const key of exits)
    for (const parent of reverse.get(key) ?? []) exits.add(parent);
  if (exits.size !== visited.size) throw Error("No terminal path");
  return d;
}
const seedSchema = z.number().int().min(0).max(0xffffffff);
const tape = z.strictObject({
  version: z.literal(1),
  experiment: z.unknown(),
  seed: seedSchema,
  actions: z.array(key).max(512),
  agent: text,
});
export type Recording = {
  version: 1;
  experiment: Experiment;
  seed: number;
  actions: string[];
  agent: string;
};
export class Simulation {
  #def: Experiment;
  #seed: number;
  #steps: { at: string; time: number; action: string }[];
  constructor(def: unknown, seed = 0) {
    this.#def = define(def);
    this.#seed = seedSchema.parse(seed);
    this.#steps = [{ at: "start", time: this.#def.startSeconds, action: "" }];
  }
  get checkpoint() {
    return this.#steps.length - 1;
  }
  get #node() {
    return this.#def.nodes[this.#steps.at(-1)!.at];
  }
  observe() {
    const n = this.#node;
    return {
      task: this.#def.task,
      prompt: n.prompt,
      time: this.#steps.at(-1)!.time,
      worlds: n.views.map((_, i) => ({
        ...n.views[(i + this.#seed) % n.views.length],
      })),
      actions: n.actions.map(({ id, label, seconds }) => ({
        id,
        label,
        seconds,
      })),
      history: this.#steps.slice(1).map((s) => s.action),
    };
  }
  step(id: string) {
    const a = this.#node.actions.find((a) => a.id === id);
    if (!a || this.checkpoint >= 512)
      throw Error("Invalid action or exhausted step budget");
    this.#steps.push({
      at: a.to,
      time: this.#steps.at(-1)!.time + a.seconds,
      action: id,
    });
    return this.observe();
  }
  rewind(index = this.checkpoint - 1) {
    if (!Number.isInteger(index) || index < 0 || index > this.checkpoint)
      throw RangeError("Invalid checkpoint");
    this.#steps.length = index + 1;
    return this.observe();
  }
  fork(index = this.checkpoint) {
    const branch = new Simulation(this.#def, this.#seed);
    branch.#steps = this.#steps.slice();
    branch.rewind(index);
    return branch;
  }
  record(agent = "human"): Recording {
    return {
      version: 1,
      experiment: structuredClone(this.#def),
      seed: this.#seed,
      actions: this.observe().history,
      agent: text.parse(agent),
    };
  }
  static replay(input: unknown) {
    const r = tape.parse(input);
    const s = new Simulation(r.experiment, r.seed);
    for (const a of r.actions) s.step(a);
    return s;
  }
  metrics() {
    const v = this.observe(),
      finished = !v.actions.length;
    const passed = v.worlds.filter((w) => w.pass).length;
    return {
      finished,
      passed,
      worlds: v.worlds.length,
      reliability: finished ? passed / v.worlds.length : null,
      robust: finished && passed === v.worlds.length,
      decisions: this.checkpoint,
      seconds: v.time,
    };
  }
}
export type View = ReturnType<Simulation["observe"]>;
export type Agent = (view: View) => string | Promise<string>;
export async function evaluate(
  def: unknown,
  agent: Agent,
  seed = 0,
  name = "custom",
  limit = 32,
) {
  const s = new Simulation(def, seed);
  while (s.observe().actions.length) {
    if (s.checkpoint >= limit) throw Error("Decision budget exceeded");
    s.step(await agent(s.observe()));
  }
  return { recording: s.record(name), metrics: s.metrics() };
}
