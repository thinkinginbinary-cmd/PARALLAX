import { test } from "node:test";
import assert from "node:assert/strict";
import { library } from "../dist/library.js";
import { audit, vary, faults, solution } from "../dist/catalog.js";
import { Simulation } from "../dist/index.js";
const cases = library();
test("100 separate graphs with unique tasks and split membership", () => {
  assert.equal(cases.length, 100);
  for (const fields of [
    cases.map((d) => d.id),
    cases.map((d) => d.experiment.task),
    cases.map((d) => JSON.stringify(d.experiment.nodes)),
  ])
    assert.equal(new Set(fields).size, 100);
  for (const split of ["train", "development", "heldout"])
    assert.ok(cases.some((c) => c.split === split));
});
for (const c of cases)
  test(
    c.id + " • graph, hidden observations, scoring and counterexamples",
    () => {
      const b = c.experiment;
      const before = JSON.stringify(b);
      const variants = [b, vary(c, 23), vary(c, 3, faults)];
      assert.deepEqual(vary(c, 23), variants[1]);
      assert.notDeepEqual(vary(c, 24), variants[1]);
      for (const d of variants) {
        const check = audit(d);
        assert.ok(check.failures > 0);
        const sim = new Simulation(d, 1);
        assert.deepEqual(sim.observe(), new Simulation(d, 0).observe());
        for (const action of solution(d)) sim.step(action);
        assert.equal(sim.metrics().robust, true);
        assert.deepEqual(
          Simulation.replay(sim.record()).metrics(),
          sim.metrics(),
        );
      }
      assert.equal(before, JSON.stringify(b));
    },
  );
