import { test } from "node:test";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import assert from "node:assert/strict";
import { serve } from "../dist/local.js";
import { Simulation, load } from "../dist/index.js";
test("loopback agent receives only observations, verifies origin and enforces a call budget", async (t) => {
  let seen;
  const server = serve(
    (view) => {
      seen = view;
      return "verify";
    },
    "Test",
    1,
  ).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const sim = new Simulation(
    load(readFileSync("experiments/booking.yaml", "utf8")),
  );
  const send = (from) =>
    fetch(origin + "/step", {
      method: "POST",
      headers: { origin: from, "content-type": "application/json" },
      body: JSON.stringify(sim.record()),
    });
  assert.equal((await send("https://example.org")).status, 403);
  assert.equal((await (await send(origin)).json()).message, "verify");
  assert.deepEqual(seen, sim.observe());
  assert.equal((await send(origin)).status, 429);
  assert.equal((await fetch(origin + "/src/cli.ts")).status, 403);
});
