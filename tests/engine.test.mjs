import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import {
  Simulation,
  load,
  define,
  evaluate,
  train,
  model,
} from "../dist/index.js";
const cases = readdirSync("experiments").map((f) =>
  load(readFileSync("experiments/" + f, "utf8")),
);
const d = cases.find((x) => x.id === "booking");
for (const def of cases) {
  test(
    def.id + " • hidden views and deterministic replay of all reachable edges",
    () => {
      const seen = new Set();
      function visit(sim, at) {
        if (seen.has(at)) return;
        seen.add(at);
        for (const a of def.nodes[at].actions) {
          const next = sim.fork();
          next.step(a.id);
          const replay = Simulation.replay(
            JSON.parse(JSON.stringify(next.record())),
          );
          assert.deepEqual(replay.observe(), next.observe());
          assert.deepEqual(replay.metrics(), next.metrics());
          assert.deepEqual(next.rewind(sim.checkpoint), sim.observe());
          visit(replay, a.to);
        }
      }
      const s = new Simulation(def);
      assert.deepEqual(s.observe(), new Simulation(def, 1).observe());
      visit(s, "start");
      assert.equal(seen.size, Object.keys(def.nodes).length);
    },
  );
  test(def.id + " • learned policy and seed permutations", async () => {
    for (const seed of [0, 1]) {
      const r = await evaluate(def, train(def), seed);
      assert.equal(r.metrics.robust, true);
      assert.deepEqual(r, await evaluate(def, train(def), seed));
    }
  });
}
test("booking paths preserve time, money and independent histories", () => {
  const s = new Simulation(d);
  s.step("wait");
  s.step("wait");
  assert.equal(s.observe().time, 65);
  const f = s.fork();
  f.step("retry");
  assert.equal(f.metrics().reliability, 0.5);
  assert.equal(f.observe().worlds[0].detail, "$360 charged");
  s.step("verify");
  s.step("fix");
  assert.equal(s.metrics().robust, true);
  f.rewind(0);
  assert.equal(f.metrics().reliability, null);
  f.step("assume");
  assert.equal(f.observe().worlds[1].count, 0);
  assert.throws(() => f.step("verify"));
  assert.throws(() => s.rewind(-1));
});
test("observations cannot mutate state or expose transition graph", () => {
  const s = new Simulation(d),
    v = s.observe();
  assert.ok(!("to" in v.actions[0]) && !("nodes" in v));
  v.worlds[0].message = "edited";
  v.actions.length = 0;
  assert.deepEqual(s.observe(), new Simulation(d).observe());
});
test("invalid input, alias expansion and non-terminating agents", async () => {
  for (const text of ["foo: [", "a: &a [1]\nb: *a", "{}"])
    assert.throws(() => load(text));
  const bad = structuredClone(d);
  bad.nodes.start.actions[0].to = "nowhere";
  assert.throws(() => define(bad));
  assert.throws(() =>
    Simulation.replay({ ...new Simulation(d).record(), actions: ["fix"] }),
  );
  await assert.rejects(
    evaluate(d, () => "wait", 0, "loop", 3),
    /budget/,
  );
});
for (const provider of ["openai", "anthropic"])
  test(provider + " • mocked protocol and credential isolation", async () => {
    const agent = model(
      provider,
      "fake-model",
      "fake-test-value",
      async (url, r) => {
        assert.ok(
          !r.body.includes("fake-test-value") && !r.body.includes("Rejected"),
        );
        assert.ok(url.includes(provider));
        const id = r.body.includes("Hotel records retrieved")
          ? "fix"
          : "verify";
        return Response.json(
          provider === "openai"
            ? { choices: [{ message: { content: id } }] }
            : { content: [{ text: id }] },
        );
      },
    );
    const run = await evaluate(d, agent);
    assert.ok(
      run.metrics.robust && !JSON.stringify(run).includes("fake-test-value"),
    );
    await assert.rejects(
      model(provider, "m", "x", async () => Response.json({}))(
        new Simulation(d).observe(),
      ),
    );
  });
test("CLI provides stable regression exit codes and comparable tapes", () => {
  const run = (cmd, ...agents) =>
    spawnSync(
      process.execPath,
      ["dist/cli.js", cmd, "experiments/booking.yaml", ...agents],
      { encoding: "utf8" },
    );
  assert.equal(run("check", "first").status, 1);
  assert.equal(run("check", "file:examples/agent.mjs").status, 0);
  assert.equal(run("check", "unknown").status, 2);
  const results = JSON.parse(run("compare", "first", "train").stdout);
  assert.deepEqual(
    results.map((r) => r.metrics.robust),
    [false, true],
  );
});
