import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";

const secretValue =
  /Bearer\s|-----BEGIN |\S+@\S+\.|(?:sk-|gh[pousr]_|github_pat_|AKIA)[\w-]{12,}/i;
const id = z
  .string()
  .regex(/^[a-zA-Z0-9._:-]{1,100}$/)
  .refine((s) => !secretValue.test(s), "Use a public identifier");
export const runtimeVersions = z
  .object({ agent: id, prompt: id, model: id, tools: id })
  .strict();
export type Versions = z.infer<typeof runtimeVersions>;
const span = z
  .object({
    id: z.number().int().positive(),
    parent: z.number().int().positive().nullable(),
    kind: z.enum(["tool", "http", "mcp"]),
    name: id,
    method: z.string().optional(),
    schema: z.json(),
    args: z.json(),
    result: z.json(),
    error: z.enum(["timeout", "abort", "error"]).nullable(),
    latencyMs: z.number().nonnegative(),
    completed: z.number().int().positive(),
  })
  .strict();
const format = z
  .object({
    format: z.literal("parallax.runtime.v1"),
    versions: runtimeVersions,
    events: z.array(span).max(10000),
  })
  .strict();
export type RuntimeTrace = z.infer<typeof format>;
export type Interaction = RuntimeTrace["events"][number];
type Json = z.infer<ReturnType<typeof z.json>>;
export type Route = { name: string; url: string; method: string };
export type CaptureOptions = {
  versions: Versions;
  routes?: Route[];
  fields?: string[];
  redact?: (path: readonly string[], value: unknown) => boolean;
};
export function parseTrace(input: unknown) {
  const t = format.parse(input);
  const seen = new Set<number>();
  for (const [i, e] of t.events.entries()) {
    if (
      e.id !== i + 1 ||
      (e.parent !== null && e.parent >= e.id) ||
      e.completed > t.events.length ||
      seen.has(e.completed)
    )
      throw Error("Invalid recording order");
    seen.add(e.completed);
  }
  return t;
}
export function saveTrace(path: string, trace: RuntimeTrace) {
  writeFileSync(path, JSON.stringify(parseTrace(trace), null, 2) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
}
export function loadTrace(path: string) {
  return parseTrace(JSON.parse(readFileSync(path, "utf8")));
}
const hidden = "[redacted]";
const sensitive =
  /authorization|bearer|password|token|cookie|secret|api.?key|email|phone|address|credential|private.?key|session/i;
function scrubber(options: CaptureOptions) {
  const allowed = new Set(options.fields);
  function clean(value: unknown, path: string[] = []): Json {
    if (options.redact?.(path, value)) return hidden;
    if (value == null) return null;
    if (Array.isArray(value)) return value.map((v) => clean(v, path));
    if (typeof value === "object") {
      // Dynamic map keys can themselves contain private identifiers.
      const kept: [string, Json][] = [];
      for (const [k, v] of Object.entries(value)) {
        if (
          !allowed.has(k) ||
          secretValue.test(k) ||
          ["__proto__", "constructor", "prototype"].includes(k)
        ) {
          kept.push([hidden, hidden]);
        } else
          kept.push([k, sensitive.test(k) ? hidden : clean(v, [...path, k])]);
      }
      return Object.fromEntries(kept);
    }
    if (!path.length) return hidden;
    if (typeof value === "string" && secretValue.test(value)) return hidden;
    return typeof value === "string" ||
      typeof value === "boolean" ||
      (typeof value === "number" && Number.isFinite(value))
      ? value
      : hidden;
  }
  return clean;
}
function routes(list: Route[] = []) {
  const map = new Map<string, string>();
  for (const r of list) {
    const u = new URL(r.url);
    if (
      !["http:", "https:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      u.hash ||
      u.search ||
      [...map.values()].includes(r.name)
    )
      throw Error("Invalid route");
    const key = r.method.toUpperCase() + " " + u.href;
    if (map.has(key)) throw Error("Duplicate route");
    map.set(key, id.parse(r.name));
  }
  return (req: Request) => {
    const name = map.get(req.method + " " + req.url);
    if (!name) throw Error("Request outside authorized routes");
    return name;
  };
}
async function body(req: Request) {
  if (!req.body) return null;
  if (!req.headers.get("content-type")?.includes("application/json"))
    throw Error("Expected JSON request");
  return req.clone().json();
}
export function recordRuntime(options: CaptureOptions) {
  const versions = runtimeVersions.parse(options.versions);
  const scope = new AsyncLocalStorage<number>(),
    events: Interaction[] = [];
  const clean = scrubber(options),
    resolve = routes(options.routes);
  let completed = 0;
  async function run<T>(
    kind: Interaction["kind"],
    name: string,
    schema: unknown,
    args: unknown,
    fn: () => Promise<T> | T,
    method?: string,
  ) {
    if (events.length >= 10000) throw Error("Trace limit reached");
    const e: Interaction = {
      id: events.length + 1,
      parent: scope.getStore() ?? null,
      kind,
      name: id.parse(name),
      schema: clean(schema),
      args: clean(args),
      result: null,
      error: null,
      latencyMs: 0,
      completed: 0,
      ...(method ? { method } : {}),
    };
    events.push(e);
    const start = performance.now();
    try {
      const v = await scope.run(e.id, fn);
      try {
        if (kind === "http") {
          const res = v as Response;
          let data: unknown = null;
          if (res.body) {
            try {
              data = await res.clone().json();
            } catch {
              data = hidden;
            }
          }
          e.result = { status: res.status, body: clean(data) };
        } else e.result = clean(v);
      } catch {
        // A logging failure after a successful write must not trigger a retry.
        e.result = hidden;
      }
      return v;
    } catch (err) {
      e.error =
        err instanceof Error && err.name === "TimeoutError"
          ? "timeout"
          : err instanceof Error && err.name === "AbortError"
            ? "abort"
            : "error";
      throw err;
    } finally {
      e.latencyMs = performance.now() - start;
      e.completed = ++completed;
    }
  }
  return {
    mode: "record" as const,
    tool<A, R>(
      name: string,
      schema: unknown,
      fn: (input: A) => R | Promise<R>,
      kind: "tool" | "mcp" = "tool",
    ) {
      return (input: A) => run(kind, name, schema, input, () => fn(input));
    },
    fetch: async (input: Request | string | URL, init?: RequestInit) => {
      const req = new Request(input, init),
        name = resolve(req);
      return run(
        "http",
        name,
        null,
        await body(req),
        () => globalThis.fetch(req, { redirect: "error" }),
        req.method,
      );
    },
    trace() {
      if (completed !== events.length) throw Error("Recording in progress");
      return parseTrace({ format: "parallax.runtime.v1", versions, events });
    },
  };
}
export type Sandbox = (request: {
  event: Interaction;
  args: unknown;
  occurrence: number;
}) => unknown | Promise<unknown>;
export const runtimeChange = z
  .object({
    name: id,
    at: z.number().int().positive().optional(),
    effect: z.enum([
      "lost",
      "offline",
      "malformed",
      "rate",
      "denied",
      "delay",
      "incomplete",
      "drift",
      "stale",
      "contradiction",
      "concurrent",
    ]),
    ms: z.number().int().min(0).max(10000).optional(),
    field: z.string().optional(),
    to: z.string().optional(),
    value: z.json().optional(),
  })
  .strict();
export type Change = z.infer<typeof runtimeChange>;
export type ReplayOptions = {
  routes?: Route[];
  changes?: Change[];
  boundary?: "root" | "http";
  sandbox?: Sandbox;
  concurrent?: () => void | Promise<void>;
};
export function replayRuntime(
  input: RuntimeTrace,
  options: ReplayOptions = {},
) {
  const trace = parseTrace(input),
    resolve = routes(options.routes);
  const tape = trace.events.filter((e) =>
    options.boundary === "http" ? e.kind === "http" : e.parent === null,
  );
  const counts = new Map<string, number>();
  const checked = z.array(runtimeChange).safeParse(options.changes ?? []);
  if (!checked.success) throw Error("Unknown effect or invalid parameters");
  const changes = checked.data;
  for (const c of changes) {
    if (
      !options.sandbox &&
      (c.at ?? 1) > tape.filter((e) => e.name === c.name).length
    )
      throw Error("Mutation outside recording");
    if (
      new Set(tape.filter((e) => e.name === c.name).map((e) => e.kind)).size > 1
    )
      throw Error("Ambiguous mutation target");
    if (
      !tape.some((e) => e.name === c.name) ||
      !Number.isSafeInteger(c.at ?? 1) ||
      (c.at ?? 1) < 1
    )
      throw Error("Unknown mutation target");
    if (["lost", "concurrent"].includes(c.effect) && !options.sandbox)
      throw Error("Effect requires sandbox");
    if (c.effect === "concurrent" && !options.concurrent)
      throw Error("Missing concurrent contract");
    if (
      c.effect === "delay" &&
      (!Number.isInteger(c.ms) || c.ms! < 0 || c.ms! > 10000)
    )
      throw Error("Invalid delay");
  }
  let cursor = 0;
  const calls: { name: string; occurrence: number; effects: string[] }[] = [];
  async function play(
    kind: Interaction["kind"],
    name: string,
    args: unknown,
    method?: string,
  ) {
    const match = (e: Interaction) =>
      e.name === name && e.kind === kind && e.method === method;
    const e = options.sandbox ? tape.find(match) : tape[cursor];
    if (!e || !match(e)) throw Error("Replay miss: operation");
    if (!options.sandbox) {
      if (
        JSON.stringify(e.args).includes(hidden) ||
        !isDeepStrictEqual(e.args, args)
      )
        throw Error("Replay miss: arguments");
      cursor++;
    }
    const occurrence = (counts.get(name) ?? 0) + 1;
    counts.set(name, occurrence);
    const selected = changes.filter(
      (c) => c.name === name && (c.at ?? 1) === occurrence,
    );
    calls.push({ name, occurrence, effects: selected.map((c) => c.effect) });
    const has = (effect: Change["effect"]) =>
      selected.some((c) => c.effect === effect);
    if (has("offline")) throw new TypeError("Injected network failure");
    if (has("rate") || has("denied")) {
      const status = has("rate") ? 429 : 403;
      if (kind !== "http") throw Error("Tool rejected " + status);
      return new Response(null, { status });
    }
    if (!options.sandbox && e.error)
      throw Object.assign(Error("Recorded " + e.error), {
        name:
          e.error === "timeout"
            ? "TimeoutError"
            : e.error === "abort"
              ? "AbortError"
              : "Error",
      });
    if (!options.sandbox && e.result === hidden)
      throw Error("Unavailable recorded result");
    const raw = options.sandbox
      ? await options.sandbox({
          event: structuredClone(e),
          args: structuredClone(args),
          occurrence,
        })
      : e.result;
    const packet =
      kind === "http"
        ? z
            .object({
              status: z.number().int().min(200).max(599),
              body: z.json(),
            })
            .parse(raw)
        : null;
    let data: unknown = structuredClone(packet ? packet.body : raw);
    if (has("concurrent")) await options.concurrent!();
    for (const c of selected) {
      if (c.effect === "delay")
        await new Promise((done) => setTimeout(done, c.ms));
      if (c.effect === "lost")
        throw new DOMException("Response lost after commit", "TimeoutError");
      if (c.effect === "malformed") {
        if (packet) return new Response("{", { status: packet.status });
        throw new SyntaxError("Malformed tool output");
      }
      if (c.effect === "stale" || c.effect === "contradiction") {
        if (c.value === undefined) throw Error("Fixture required");
        data = structuredClone(c.value);
      }
      if (c.effect === "incomplete" || c.effect === "drift") {
        if (
          !data ||
          typeof data !== "object" ||
          !c.field ||
          !Object.hasOwn(data, c.field)
        )
          throw Error("Missing mutation field");
        const obj = data as Record<string, unknown>;
        if (c.effect === "drift") {
          if (!c.to) throw Error("Missing new field");
          Object.defineProperty(obj, c.to, {
            value: obj[c.field],
            enumerable: true,
            configurable: true,
          });
        }
        delete obj[c.field];
      }
    }
    if (!packet) return data;
    return data === null
      ? new Response(null, { status: packet.status })
      : Response.json(data, { status: packet.status });
  }
  return {
    mode: "replay" as const,
    calls,
    tool<A, R = unknown>(name: string, kind: "tool" | "mcp" = "tool") {
      return (args: A) => play(kind, name, args) as Promise<R>;
    },
    fetch: async (input: Request | string | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      return (await play(
        "http",
        resolve(req),
        await body(req),
        req.method,
      )) as Response;
    },
    assertConsumed() {
      if (!options.sandbox && cursor !== tape.length)
        throw Error("Unconsumed interactions");
    },
  };
}
