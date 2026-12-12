import test from "node:test";
import assert from "node:assert/strict";
import {
  families,
  disruptions,
  policy,
  toolTrial,
  reproduce,
  interval,
  library,
} from "../dist/index.js";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("v0.3 PARALLAX-100 definitions and splits remain fixed", () => {
  assert.equal(
    createHash("sha256").update(JSON.stringify(library())).digest("hex"),
    "928a294030585978a1fcc08bb66eaf9321407b2385c74177f34d7877f2fb97a6",
  );
});
test("confirmation is reproducible and a duplicate requires both events", async () => {
  const run = () => reproduce("dispatch", policy("dispatch", "mixed"));
  const f = await run();
  assert.deepEqual(f, await run());
  assert.deepEqual(f.conditions, ["timeout", "peer"]);
  assert.equal(f.failure, "duplicate");
  assert.equal(f.confirmed, 14);
  assert.equal(f.search.length, 5);
  assert.ok(f.search.slice(0, -1).every((x) => !Object.keys(x.counts).length));
  for (const row of f.confirmation) {
    assert.ok(
      (
        await toolTrial(
          "dispatch",
          row.seed,
          row.conditions,
          policy("dispatch", "verify"),
        )
      ).passed,
    );
  }
});
test("all fault combinations have a passing protocol", async () => {
  for (const family of families)
    for (let i = 0; i < 16; i++) {
      const row = await toolTrial(
        family,
        i,
        disruptions.filter((_, j) => i & (1 << j)),
        policy(family, "verify"),
      );
      assert.ok(row.passed, JSON.stringify(row));
    }
});
test("invalid output and unsupported success cannot mutate evidence", async () => {
  const row = await toolTrial("dispatch", 1, disruptions, () => (v) => {
    assert.deepEqual(Object.keys(v), ["task", "history"]);
    if (!v.history.length) return { tool: "write", value: 1.2 };
    v.history.push({ result: "committed" });
    return { tool: "finish" };
  });
  assert.equal(row.failure, "unsupported claim");
  assert.equal(row.errors, 1);
  assert.equal(row.history.length, 2);
  assert.ok(!row.final.done);
  assert.throws(() => interval(4, 3));
  assert.ok(Math.abs(interval(0, 6)[1] - 0.3903) < 0.001);
  await assert.rejects(
    reproduce("dispatch", policy("dispatch", "verify"), 1, 3),
    /No failure/,
  );
});
test("generated regression runs in isolation", () => {
  const dir = mkdtempSync(join(tmpdir(), "tool-repro-"));
  try {
    execFileSync(process.execPath, [
      "examples/discover-tools.mjs",
      "dispatch",
      "mixed",
      dir,
    ]);
    execFileSync(
      process.execPath,
      ["--test", join(dir, "regression.test.mjs")],
      { env: { ...process.env, NODE_TEST_CONTEXT: undefined } },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("the paired runner rejects equal failure rates under uncontrolled randomness", async () => {
  const { pairedSearch } = await import("../dist/index.js");
  let i = 0;
  await assert.rejects(
    pairedSearch(
      ["noise"],
      async (_, c) => {
        const passed = Boolean((i++ % 2) ^ c.length);
        return { passed, failure: passed ? "" : "miss" };
      },
      42,
      12,
      0.25,
    ),
    /No failure/,
  );
});
test("repeat on a frozen graph writes red and green regression checks", () => {
  const dir = mkdtempSync(join(tmpdir(), "repeat-"));
  try {
    execFileSync(process.execPath, [
      "dist/cli.js",
      "repeat",
      "booking",
      "file:examples/optimistic.mjs",
      dir,
      "42",
      "6",
    ]);
    const run = (agent) =>
      execFileSync(
        process.execPath,
        ["--test", join(dir, "regression.test.mjs")],
        {
          env: {
            ...process.env,
            NODE_TEST_CONTEXT: undefined,
            AGENT: "examples/" + agent + ".mjs",
          },
          stdio: "pipe",
        },
      );
    assert.throws(
      () => run("optimistic"),
      (e) => e.status === 1 && e.stdout.toString().includes("failure at seed"),
    );
    assert.match(run("resilient").toString(), /pass 2/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
