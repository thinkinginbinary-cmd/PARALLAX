import test from "node:test";
import assert from "node:assert/strict";
import {
  recordRuntime,
  replayRuntime,
  loadTrace,
  saveTrace,
  parseTrace,
} from "../dist/index.js";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const versions = { agent: "a1", prompt: "p1", model: "m1", tools: "t1" };
const opts = {
  versions,
  fields: ["type", "id", "value", "token", "notes", "password", "nested"],
  redact: (p) => p.at(-1) === "notes",
};
test("portable trace masks private fields, error text and stacks, never changes the live result", async () => {
  const r = recordRuntime(opts);
  const fn = r.tool("x", { type: "object" }, (x) => ({
    ...x,
    password: "private",
    nested: { token: "secret", notes: "redact", other: "secret" },
  }));
  assert.equal((await fn({ id: 1 })).password, "private");
  await assert.rejects(
    r.tool("fail", {}, async () => {
      throw Error("customer-content");
    })({}),
  );
  const dir = mkdtempSync(join(tmpdir(), "tape-")),
    path = join(dir, "record.json");
  try {
    saveTrace(path, r.trace());
    assert.throws(() => saveTrace(path, r.trace()));
    if (process.platform !== "win32")
      assert.equal(statSync(path).mode & 0o777, 0o600);
    const trace = loadTrace(path);
    assert.doesNotMatch(
      JSON.stringify(trace),
      /private|secret|customer-content|"redact"/,
    );
    assert.equal(trace.events[0].schema.type, "object");
    assert.equal(trace.events[1].error, "error");
    assert.throws(() => parseTrace({ ...trace, format: "v99" }));
    const p = replayRuntime(trace);
    await assert.rejects(p.tool("x")({ id: 3 }), /arguments/);
    await p.tool("x")({ id: 1 });
    await assert.rejects(p.tool("fail")({}), /Recorded error/);
    p.assertConsumed();
    await assert.rejects(p.tool("fail")({}), /miss/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("record and replay deny unregistered HTTP and replay never calls fetch", async (t) => {
  const url = "https://example.invalid/test";
  const routes = [{ name: "check", url, method: "GET" }];
  const stub = t.mock.method(globalThis, "fetch", async (req, init) => {
    assert.equal(init.redirect, "error");
    return Response.json({ value: 1 });
  });
  const r = recordRuntime({ ...opts, routes });
  await assert.rejects(r.fetch(url + "?token=test"));
  await assert.rejects(r.fetch(url, { method: "POST" }));
  await r.tool("outer", {}, async () =>
    (await r.fetch(url, { headers: { authorization: "never-record" } })).json(),
  )({});
  const trace = r.trace();
  assert.equal(trace.events[1].parent, 1);
  assert.doesNotMatch(JSON.stringify(trace), /example.invalid|never-record/);
  const replay = (changes = []) =>
    replayRuntime(trace, { routes, boundary: "http", changes });
  await assert.rejects(replay().fetch("https://example.invalid/else"));
  assert.equal((await replay().fetch(url)).status, 200);
  for (const [effect, code] of [
    ["rate", 429],
    ["denied", 403],
  ])
    assert.equal(
      (await replay([{ name: "check", effect }]).fetch(url)).status,
      code,
    );
  await assert.rejects(
    replay([{ name: "check", effect: "offline" }]).fetch(url),
  );
  await assert.rejects(
    (await replay([{ name: "check", effect: "malformed" }]).fetch(url)).json(),
  );
  for (const [effect, expected] of [
    ["drift", { v: 1 }],
    ["incomplete", {}],
    ["stale", { value: 0 }],
    ["contradiction", { value: 0 }],
  ])
    assert.deepEqual(
      await (
        await replay([
          {
            name: "check",
            effect,
            field: "value",
            to: "v",
            value: { value: 0 },
          },
        ]).fetch(url)
      ).json(),
      expected,
    );
  assert.throws(() => replay([{ name: "check", effect: "lost" }]), /sandbox/);
  assert.equal(stub.mock.callCount(), 1);
});
test("delayed completion, intermittent outages and sandbox interleaving", async () => {
  const r = recordRuntime(opts);
  const call = r.tool("x", {}, (v) => v);
  await Promise.all([call({ id: 1 }), call({ id: 2 })]);
  const p = replayRuntime(r.trace(), {
    changes: [{ name: "x", effect: "delay", ms: 20 }],
  });
  const done = [];
  await Promise.all(
    [1, 2].map(async (id) => done.push((await p.tool("x")({ id })).id)),
  );
  assert.deepEqual(done, [2, 1]);
  let n = 0;
  const w = replayRuntime(r.trace(), {
    sandbox: () => ({ value: ++n }),
    concurrent: () => {
      n++;
    },
    changes: [
      { name: "x", effect: "offline" },
      { name: "x", at: 2, effect: "concurrent" },
      { name: "x", at: 2, effect: "lost" },
    ],
  });
  await assert.rejects(w.tool("x")({}));
  assert.equal(n, 0);
  await assert.rejects(w.tool("x")({}), { name: "TimeoutError" });
  assert.equal(n, 2);
  assert.equal((await w.tool("x")({})).value, 3);
  await assert.rejects(w.tool("unknown")({}), /miss/);
});
test("private dynamic keys and response logging failures never leak or retry a commit", async () => {
  const r = recordRuntime({
    ...opts,
    redact: (path) => {
      if (path.includes("value")) throw Error("private");
      return false;
    },
  });
  const input = { "private-user@example.org": 1, id: 42 };
  let writes = 0;
  const write = r.tool("write", {}, () => ({ value: ++writes }));
  assert.equal((await write(input)).value, 1);
  assert.equal(writes, 1);
  const tape = r.trace();
  assert.doesNotMatch(JSON.stringify(tape), /private/);
  assert.equal(tape.events[0].result, "[redacted]");
  await assert.rejects(replayRuntime(tape).tool("write")(input), /arguments/);
  assert.throws(() =>
    replayRuntime(tape, { changes: [{ name: "write", effect: "unknown" }] }),
  );
  assert.throws(() =>
    replayRuntime(tape, {
      changes: [{ name: "write", effect: "offline", at: 2 }],
    }),
  );
});
