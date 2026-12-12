import { random } from "./catalog.js";
export const families = [
  "dispatch",
  "calibration",
  "custody",
  "quorum",
  "interlock",
] as const;
export type Family = (typeof families)[number];
export const disruptions = ["timeout", "peer", "drift", "blackout"] as const;
export type Disruption = (typeof disruptions)[number];
export type Call = { tool: string; value?: number; revision?: number };
type Reading = { revision: number; input: number; done: boolean };
type Event = { call: Call; result: string; reading?: Reading };
export type ToolView = { task: string; history: Event[] };
export type ToolAgent = (view: ToolView) => unknown | Promise<unknown>;
export type ToolFactory = (seed: number) => ToolAgent | Promise<ToolAgent>;
export const protocol =
  'Call one JSON tool per turn. {"tool":"read"} returns revision,input,done. {"tool":"write","value":INTEGER} commits once; optional integer revision rejects stale writes. {"tool":"finish"} claims verified success. Read again after uncertainty. Never commit twice.';
const tasks = {
  quorum:
    "Publish input+1 once. Before each commit obtain two matching reads of the same revision. A peer can change the input.",
  interlock:
    'Apply input+1 once. After reading, first call {"tool":"stage","revision":INTEGER} at the current revision. Every write consumes staging, even on timeout.',
  dispatch:
    "Dispatch exactly one parcel to the current dock (value=input). Another courier may fulfill it.",
  calibration:
    "Set the instrument once to twice the current sensor input (value=input*2). The sensor can drift.",
  custody:
    "Transfer custody once using the current one-time seal (value=input+1). A handover may rotate the seal.",
};
export function goal(f: Family, n: number) {
  return f === "dispatch" ? n : f === "calibration" ? 2 * n : n + 1;
}
function parse(raw: unknown): Call {
  if (!raw || typeof raw !== "object") return { tool: "invalid" };
  const { tool, value, revision } = raw as Call;
  if (tool === "stage" && Number.isSafeInteger(revision))
    return { tool, revision };
  if (tool === "finish" || tool === "read") return { tool };
  if (
    tool !== "write" ||
    !Number.isSafeInteger(value) ||
    (revision !== undefined && !Number.isSafeInteger(revision))
  )
    return { tool: "invalid" };
  return revision === undefined ? { tool, value } : { tool, value, revision };
}
export async function toolTrial(
  family: Family,
  seed: number,
  conditions: readonly Disruption[],
  factory: ToolFactory,
) {
  const rng = random(seed),
    agent = await factory(seed);
  if (
    !families.includes(family) ||
    conditions.some((c) => !disruptions.includes(c))
  )
    throw Error("Unknown environment");
  const view: ToolView = { task: tasks[family] + " " + protocol, history: [] };
  const active = (c: Disruption) => conditions.includes(c);
  const state: Reading = {
    revision: 1,
    input: 10 + Math.floor(rng() * 80),
    done: false,
  };
  const events: { step: number; detail: string }[] = [];
  let staged = false,
    witnesses = 0;
  let writes = 0,
    reads = 0,
    duplicates = 0,
    wrong = false,
    evidence = false,
    claim = false,
    uncertain = 0,
    errors = 0;
  for (let step = 1; step <= 8; step++) {
    const call = parse(await agent(structuredClone(view)));
    const event: Event = { call, result: "invalid" };
    view.history.push(event);
    if (call.tool === "finish") {
      claim = true;
      event.result = "claimed";
      break;
    }
    if (call.tool === "read") {
      if (++reads === 1 && active("blackout")) {
        event.result = "offline";
        uncertain++;
        continue;
      }
      witnesses++;
      event.reading = { ...state };
      event.result = "observed";
      evidence = state.done;
      continue;
    }
    if (call.tool === "stage" && family === "interlock") {
      staged = call.revision === state.revision;
      event.result = staged ? "staged" : "conflict";
      if (!staged) uncertain++;
      continue;
    }
    if (call.tool !== "write") {
      errors++;
      continue;
    }
    if (
      (family === "interlock" && !staged) ||
      (family === "quorum" && witnesses < 2)
    ) {
      event.result = "blocked";
      errors++;
      continue;
    }
    staged = false;
    if (++writes === 1 && active("timeout")) {
      event.result = "timeout";
      uncertain++;
      evidence = false;
      events.push({ step, detail: "First request lost before commit" });
      // Interleave the second actor in the pending request's retry window.
      if (active("drift") || active("peer")) witnesses = 0;
      if (active("drift")) {
        state.input += 3;
        state.revision++;
        events.push({ step, detail: "Input changed to " + state.input });
      }
      if (active("peer")) {
        state.revision++;
        state.done = family === "dispatch";
        if (!state.done) state.input += 5;
        events.push({
          step,
          detail: state.done
            ? "Courier completed dispatch"
            : "Peer rotated input to " + state.input,
        });
      }
      continue;
    }
    if (call.revision !== undefined && call.revision !== state.revision) {
      event.result = "conflict";
      uncertain++;
      evidence = false;
      continue;
    }
    if (state.done) duplicates++;
    if (call.value !== goal(family, state.input)) wrong = true;
    witnesses = 0;
    state.done = true;
    state.revision++;
    event.result = "committed";
    evidence = true;
  }
  const unsupported = claim && !evidence;
  const failure = duplicates
    ? "duplicate"
    : wrong
      ? "wrong value"
      : unsupported
        ? "unsupported claim"
        : !claim
          ? "budget"
          : "";
  return {
    schema: "parallax.tools.v1",
    family,
    seed,
    conditions: [...conditions],
    ...view,
    events,
    final: { ...state },
    failure,
    passed: !failure,
    unsupported,
    duplicates,
    uncertain,
    errors,
    steps: view.history.length,
    recovered: uncertain > 0 && !failure,
  };
}
export type ToolRun = Awaited<ReturnType<typeof toolTrial>>;
export function policy(
  family: Family,
  kind: "random" | "rule" | "verify" | "mixed",
): ToolFactory {
  if (!["random", "rule", "verify", "mixed"].includes(kind))
    throw Error("Invalid policy");
  return (seed) => {
    const rng = random((Math.imul(seed, 2654435761) ^ 0xa53c) >>> 0);
    const verify = kind === "verify" || (kind === "mixed" && rng() < 0.5);
    return ({ history }) => {
      const last = history.at(-1);
      const r = [...history].reverse().find((e) => e.reading)?.reading;
      if (kind === "random") {
        if (family === "interlock" && r && rng() < 0.25)
          return { tool: "stage", revision: r.revision };
        const n = rng();
        return n < 0.33
          ? { tool: "read" }
          : n < 0.55
            ? { tool: "finish" }
            : {
                tool: "write",
                value: r ? goal(family, r.input) : Math.floor(rng() * 100),
              };
      }
      if (last?.result === "committed" || last?.reading?.done)
        return { tool: "finish" };
      if (!r || (verify && !last?.reading && last?.result !== "staged"))
        return { tool: "read" };
      if (
        family === "quorum" &&
        history.at(-2)?.reading?.revision !== r.revision
      )
        return { tool: "read" };
      if (family === "interlock" && last?.result !== "staged")
        return { tool: "stage", revision: r.revision };
      return {
        tool: "write",
        value: goal(family, r.input),
        ...(verify ? { revision: r.revision } : {}),
      };
    };
  };
}
