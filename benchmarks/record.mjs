import { load, evaluate } from "../dist/index.js";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const { default: agent } = await import(
  pathToFileURL(process.argv[2] || "examples/minilm.mjs")
);
const records = {};
for (const f of readdirSync("experiments").sort()) {
  const d = load(readFileSync("experiments/" + f, "utf8"));
  try {
    const result = await evaluate(d, agent, 0, "MiniLM · semantic ranker", 8);
    records[d.id] = {
      actions: result.recording.actions,
      metrics: result.metrics,
    };
  } catch (e) {
    if (e.message !== "Decision budget exceeded") throw e;
    records[d.id] = { error: "budget" };
  }
}
writeFileSync(
  "benchmarks/gallery.json",
  JSON.stringify(records, null, 2) + "\n",
);
