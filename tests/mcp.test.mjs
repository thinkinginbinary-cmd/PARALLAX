import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadTrace } from "../dist/index.js";
test("MCP discovery and invocation survive transport shutdown, missing content causes a regression", () => {
  const dir = mkdtempSync(join(tmpdir(), "mcp-"));
  try {
    const path = join(dir, "mcp.json");
    const r = JSON.parse(
      execFileSync(process.execPath, ["examples/mcp-runtime.mjs", path], {
        encoding: "utf8",
      }),
    );
    const trace = loadTrace(path);
    assert.equal(trace.events[1].schema.properties.sku.type, "string");
    assert.deepEqual(trace.events[1].args, { sku: "A7" });
    assert.equal(r.invocations, 1);
    assert.equal(r.rows[1].before.failure, "unsupported availability");
    assert.equal(r.rows[1].after.passed, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
