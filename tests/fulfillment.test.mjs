import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { compareRuntime, loadTrace } from "../dist/index.js";
import { makeVariant } from "../examples/fulfillment/replay.mjs";
test("independent worker persists one order, captured race fails original and passes fixed regression", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "fulfillment-"));
  try {
    const run = (args, candidate = "fixed") =>
      execFileSync(process.execPath, args, {
        stdio: "pipe",
        encoding: "utf8",
        env: {
          ...process.env,
          NODE_TEST_CONTEXT: undefined,
          CANDIDATE: candidate,
        },
      });
    const command = [
      "examples/fulfillment/server.mjs",
      join(dir, "independent.sqlite"),
    ];
    assert.match(run(command), /fulfilled 1 committed/);
    assert.match(run(command), /already fulfilled 1 committed/);
    run(["examples/fulfillment/demo.mjs", dir]);
    const trace = loadTrace(join(dir, "trace.json"));
    assert.deepEqual(
      trace.events.map((e) => e.name),
      ["fulfill", "lookup", "place"],
    );
    assert.doesNotMatch(JSON.stringify(trace), /127\.0\.0\.1|http:/);
    const d = JSON.parse(readFileSync(join(dir, "discovery.json")));
    assert.deepEqual(d.conditions, ["lookup/stale/2", "place/lost/1"]);
    assert.ok(d.search.slice(0, 2).every((s) => !Object.keys(s.counts).length));
    assert.match(
      readFileSync(join(dir, "timeline.html"), "utf8"),
      /duplicate order/,
    );
    const cmd = ["--test", join(dir, "regression.test.mjs")];
    assert.throws(
      () => run(cmd, "original"),
      (e) => e.status === 1 && e.stdout.includes("duplicate order"),
    );
    assert.match(run(cmd), /pass 1/);
    const transport = t.mock.method(globalThis, "fetch", () => {
      throw Error("live transport forbidden");
    });
    const reverse = await compareRuntime(
      d.plans,
      makeVariant(trace, "fixed"),
      makeVariant(trace, "original"),
    );
    assert.equal(reverse.introduced, 12);
    assert.equal(reverse.unchanged, 12);
    assert.equal(transport.mock.callCount(), 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("changes to prompts and actions are reported separately from failures", async () => {
  const baseline = {
    versions: { agent: "a", prompt: "p1", tools: "v1", model: "local" },
    run: async () => ({ passed: true, failure: "", steps: ["read"] }),
  };
  const candidate = {
    versions: { ...baseline.versions, prompt: "p2" },
    run: async () => ({ passed: true, failure: "", steps: ["read", "verify"] }),
  };
  const r = await compareRuntime(
    [{ seed: 1, changes: [] }],
    baseline,
    candidate,
  );
  assert.equal(r.changed, 1);
  assert.equal(r.candidate.prompt, "p2");
  assert.equal(r.introduced, 0);
});
test("a serialized baseline needs no original implementation to detect prompt drift", async () => {
  const { freezeRuntime, compareFrozen } = await import("../dist/index.js");
  const versions = {
    agent: "worker",
    prompt: "v1",
    model: "rule",
    tools: "v2",
  };
  const snapshot = JSON.parse(
    JSON.stringify(
      await freezeRuntime([{ seed: 1, changes: [] }], {
        versions,
        run: async () => ({ passed: true, failure: "", steps: ["verified"] }),
      }),
    ),
  );
  const candidate = {
    versions: { ...versions, prompt: "v2" },
    run: async (plan) => {
      assert.deepEqual(plan, { seed: 1, changes: [] });
      return { passed: false, failure: "duplicate", steps: ["retry"] };
    },
  };
  const result = await compareFrozen(snapshot, candidate);
  assert.equal(result.introduced, 1);
  assert.equal(result.baseline.prompt, "v1");
  await assert.rejects(
    compareFrozen({ ...snapshot, format: "unknown" }, candidate),
  );
});
