import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { replayRuntime, verifyRecording } from "../dist/index.js";

// Captured with v0.5.0 (14dd8e4) before the rename. Never regenerate in tests.
const fixture = (name) =>
  JSON.parse(
    readFileSync(new URL("./legacy/" + name + ".json", import.meta.url)),
  );

test("v0.5.0 booking signature requires the original pinned key", async () => {
  const signed = fixture("signed");
  const key =
    "42b0c8cb517a158e74bdf1a4e133c702d587d0b92db680a79709afcd920bb297";
  const sim = await verifyRecording(signed, key);
  assert.equal(sim.metrics().passed, 2);
  await assert.rejects(
    verifyRecording(signed, "00".repeat(32)),
    /Different signing key/,
  );
});

test("v0.5.0 runtime trace replays offline", async () => {
  const player = replayRuntime(fixture("runtime"));
  assert.deepEqual(await player.tool("double")({ n: 3 }), { n: 6 });
  player.assertConsumed();
});

test("both Ghoststar commands use the packaged CLI", () => {
  const pkg = JSON.parse(readFileSync("package.json"));
  assert.equal(pkg.name, "ghoststar");
  assert.equal(pkg.bin.ghoststar, "./dist/cli.js");
  assert.equal(pkg.bin["ghoststar-js"], pkg.bin.ghoststar);
});
