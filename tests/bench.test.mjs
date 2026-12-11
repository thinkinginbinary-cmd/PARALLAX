import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { benchmark } from "../dist/benchmark.js";
import { load, Simulation } from "../dist/index.js";
test("published baselines replay against each held-out input hash", async () => {
  for (const id of ["first", "minilm"]) {
    const report = JSON.parse(readFileSync("benchmarks/" + id + ".json"));
    let passes = 0;
    for (const row of report.rows) {
      const source = readFileSync("benchmarks/heldout/" + row.file, "utf8");
      assert.equal(createHash("sha256").update(source).digest("hex"), row.hash);
      if (row.error) continue;
      const sim = new Simulation(load(source), row.seed);
      row.actions.forEach((a) => sim.step(a));
      assert.deepEqual(sim.metrics(), row.metrics);
      if (sim.metrics().robust) passes++;
    }
    assert.equal(report.passed, passes);
    assert.equal(report.allWorldRate, passes / report.rows.length);
  }
});
test("evaluation errors remain in denominator", async () => {
  const report = await benchmark(
    "benchmarks/heldout",
    "invalid",
    async () => () => "none",
    2,
  );
  assert.equal(report.total, 12);
  assert.equal(report.errors, 12);
  assert.equal(report.allWorldRate, 0);
});
