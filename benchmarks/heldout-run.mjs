// Optional CPU benchmark, independent of the first-action dataset.
import { batch, library } from "../dist/index.js";
import { writeFileSync } from "node:fs";
import rank from "../examples/minilm.mjs";
const rows = await batch(
  library().filter((e) => e.split === "heldout"),
  {
    model: "Xenova/all-MiniLM-L6-v2 q8 cosine",
    origin: "local-inference",
    seeds: [0],
    stable: true,
    create: () => rank,
  },
);
writeFileSync(
  "benchmarks/minilm-heldout.jsonl",
  rows.map((r) => JSON.stringify(r)).join("\n") + "\n",
);
console.log({
  attempts: rows.length,
  robust: rows.filter((r) => r.metrics.robust).length,
  incomplete: rows.filter((r) => !r.metrics.finished).length,
});
