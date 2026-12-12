import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { evaluate, type Agent } from "./engine.js";
import { load } from "./loader.js";
export async function benchmark(
  folder: string,
  spec: string,
  create: () => Promise<Agent>,
  trials = 1,
) {
  if (!Number.isInteger(trials) || trials < 1 || trials > 100)
    throw Error("Use 1–100 trials");
  const files = readdirSync(folder)
    .filter((n) => /\.(ya?ml|json)$/.test(n))
    .sort();
  if (!files.length) throw Error("No experiments");
  const rows = [];
  for (const file of files) {
    const bytes = readFileSync(join(folder, file));
    const hash = createHash("sha256").update(bytes).digest("hex");
    const def = load(bytes.toString());
    for (let trial = 0; trial < trials; trial++) {
      const row = { file, hash, trial, seed: trial % def.worlds.length };
      const agent = await create();
      try {
        const result = await evaluate(def, agent, row.seed, spec, 8);
        rows.push({
          ...row,
          actions: result.recording.actions,
          metrics: result.metrics,
        });
      } catch (e) {
        const error = e instanceof Error ? e.message : "";
        rows.push({
          ...row,
          error: error.includes("budget")
            ? "budget"
            : error === "Invalid model action"
              ? "format"
              : "agent",
        });
      }
    }
  }
  const passed = rows.filter((r) => "metrics" in r && r.metrics.robust).length;
  return {
    protocol: 1,
    agent: spec,
    trials,
    total: rows.length,
    passed,
    errors: rows.filter((r) => "error" in r).length,
    allWorldRate: passed / rows.length,
    rows,
  };
}
