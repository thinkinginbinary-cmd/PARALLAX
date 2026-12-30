import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import {
  Simulation,
  library,
  model,
  batch,
  writeDataset,
  discover,
  saveDiscovery,
  vary,
} from "../dist/index.js";
import optimistic from "../examples/optimistic.mjs";
const items = library();
const booking = items.find((d) => d.id === "booking");
function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "lab-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test("stable split exports are byte-identical, include failed attempts and replay", async (t) => {
  const opts = {
    model: "first",
    origin: "local-policy",
    stable: true,
    seeds: [0, 3],
    create: () => (v) => v.actions[0].id,
  };
  const a = scratch(t),
    b = scratch(t);
  const traces = await batch(items, opts);
  writeDataset(a, traces);
  writeDataset(b, await batch(items, opts));
  assert.equal(traces.length, 200);
  for (const split of ["train", "validation", "test"]) {
    for (const ext of ["jsonl", "csv"]) {
      const file = split + "." + ext;
      assert.equal(
        readFileSync(join(a, file), "utf8"),
        readFileSync(join(b, file), "utf8"),
      );
    }
  }
  for (const row of traces) {
    const sim = new Simulation(
      vary(
        items.find((i) => i.id === row.experiment),
        row.seed,
      ),
      row.seed,
    );
    for (const step of row.steps) {
      assert.deepEqual(sim.observe(), step.observation);
      assert.deepEqual(sim.step(step.action).worlds, step.result);
    }
    assert.deepEqual(sim.metrics(), row.metrics);
    assert.equal(row.execution_ms, null);
  }
});
for (const provider of ["openai", "anthropic"])
  test(
    provider + " mocked token accounting, timing and redacted errors",
    async () => {
      const opts = {
        model: "mock",
        origin: "custom",
        seeds: [0],
        create: (report) =>
          model(
            provider,
            "mock",
            "test",
            async (url, options) => {
              const { actions } = JSON.parse(
                JSON.parse(options.body).messages[0].content.split("\n").at(-1),
              );
              const id = actions.find((a) => a.label === "Retry booking").id;
              return Response.json({
                model: "mock-r1",
                usage:
                  provider === "openai"
                    ? {
                        prompt_tokens: 45,
                        completion_tokens: 1,
                        cost_usd: 0.001,
                      }
                    : { input_tokens: 45, output_tokens: 1 },
                content: [{ text: id }],
                choices: [{ message: { content: id } }],
              });
            },
            report,
          ),
      };
      const [r] = await batch([booking], opts);
      assert.equal(r.steps[0].usage[0].inputTokens, 45);
      assert.equal(r.steps[0].usage[0].outputTokens, 1);
      assert.equal(r.cost_usd, provider === "openai" ? 0.001 : null);
      assert.equal(r.steps[0].tool, "Retry booking");
      assert.ok(r.execution_ms >= 0);
      const [failed] = await batch([booking], {
        ...opts,
        create: () =>
          model(
            provider,
            "mock",
            "secret",
            async () => new Response("secret", { status: 429 }),
          ),
      });
      assert.equal(failed.failure, "agent-error");
      assert.ok(!JSON.stringify(failed).includes("secret"));
    },
  );
test("seeded search minimizes an actual stale-view regression and generates a red/green test", async (t) => {
  const r = await discover(booking, () => optimistic, 42);
  assert.deepEqual(r.minimal, ["stale"]);
  assert.ok(r.originalStates > r.reducedStates);
  assert.ok(Simulation.replay(r.control).metrics().robust);
  assert.equal(r.checkpoint, 1);
  assert.deepEqual(
    r.failure.actions.slice(0, r.checkpoint),
    r.repair.actions.slice(0, r.checkpoint),
  );
  const out = scratch(t);
  saveDiscovery(out, r);
  const run = (name) =>
    spawnSync(process.execPath, ["--test", join(out, "regression.test.mjs")], {
      env: {
        ...process.env,
        NODE_TEST_CONTEXT: undefined,
        AGENT: "examples/" + name + ".mjs",
        GHOSTSTAR_SDK: resolve("dist/index.js"),
      },
      encoding: "utf8",
    });
  const red = run("optimistic");
  assert.equal(red.status, 1);
  assert.match(red.stdout, /false !== true/);
  const green = run("resilient");
  assert.equal(green.status, 0, green.stdout);
});
test("frozen dataset and encoder records match split, graph hash, observations, and outcomes", async () => {
  const { createHash } = await import("node:crypto");
  for (const [path, split] of [
    ["dataset/data/train", "train"],
    ["dataset/data/validation", "development"],
    ["dataset/data/test", "heldout"],
    ["benchmarks/minilm-heldout", "heldout"],
  ]) {
    const rows = readFileSync(path + ".jsonl", "utf8")
      .trim()
      .split("\n")
      .map((s) => JSON.parse(s));
    assert.deepEqual(
      rows.map((r) => r.experiment),
      items.filter((e) => e.split === split).map((e) => e.id),
    );
    for (const row of rows) {
      assert.equal(row.split, split);
      const d = vary(
        items.find((e) => e.id === row.experiment),
        row.seed,
        row.mutations,
      );
      assert.equal(
        row.graph_sha256,
        createHash("sha256").update(JSON.stringify(d)).digest("hex"),
      );
      const sim = new Simulation(d, row.seed);
      for (const step of row.steps) {
        assert.deepEqual(sim.observe(), step.observation);
        assert.deepEqual(sim.step(step.action).worlds, step.result);
      }
      assert.deepEqual(sim.metrics(), row.metrics);
      assert.deepEqual(sim.observe().worlds, row.outcome);
    }
  }
});
