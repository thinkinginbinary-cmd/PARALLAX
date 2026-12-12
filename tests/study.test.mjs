import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("regenerate policies and rescore frozen local tool calls byte for byte", () => {
  const dir = mkdtempSync(join(tmpdir(), "study-"));
  try {
    execFileSync(process.execPath, ["benchmarks/tools.mjs", dir]);
    for (const name of [
      "results.json",
      ...["development", "heldout", "qwen", "paired", "counterfactual"].map(
        (n) => n + ".jsonl",
      ),
    ])
      assert.equal(
        readFileSync(join(dir, name), "utf8"),
        readFileSync(join("research", name), "utf8"),
      );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
