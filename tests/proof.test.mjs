import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  load,
  Simulation,
  keys,
  signRecording,
  verifyRecording,
} from "../dist/index.js";
test("Ed25519 binds the scenario, actions, label and seed to a pinned public key", async () => {
  const sim = new Simulation(
    load(readFileSync("experiments/booking.yaml", "utf8")),
  );
  sim.step("verify");
  sim.step("fix");
  const pair = await keys(),
    signed = await signRecording(sim.record(), pair.privateKey);
  assert.equal(signed.key, pair.publicKey);
  const restored = await verifyRecording(
    JSON.parse(JSON.stringify(signed)),
    pair.publicKey,
  );
  assert.deepEqual(restored.metrics(), sim.metrics());
  await assert.rejects(verifyRecording(signed, (await keys()).publicKey));
  for (const change of [
    (r) => (r.actions = ["retry"]),
    (r) => (r.seed = 1),
    (r) => (r.agent = "changed"),
    (r) => (r.experiment.task = "changed"),
  ]) {
    const copy = structuredClone(signed);
    change(copy.recording);
    await assert.rejects(verifyRecording(copy, pair.publicKey), /signature/);
  }
});
