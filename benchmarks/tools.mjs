import {
  families,
  toolTrial,
  disruptions,
  policy,
  interval,
  reproduce,
  random,
} from "../dist/index.js";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const dir = process.argv[2] || "runs/study";
mkdirSync(dir, { recursive: true });
const save = (name, rows) =>
  writeFileSync(
    join(dir, name + ".jsonl"),
    rows.map((r) => JSON.stringify(r)).join("\n") + "\n",
  );
const live = process.argv[3]
  ? (await import(pathToFileURL(resolve(process.argv[3])))).default
  : null;
const frozen = live
  ? []
  : readFileSync(new URL("../research/qwen.jsonl", import.meta.url), "utf8")
      .trim()
      .split("\n")
      .map((s) => JSON.parse(s));
const baselines = [],
  model = [],
  paired = [];
for (const family of families) {
  const rng = random(9017);
  for (let i = 0; i < 16; i++) {
    const seed = Math.floor(rng() * 4294967296),
      conditions = disruptions.filter((_, j) => i & (1 << j));
    for (const agent of ["random", "rule", "verify"])
      baselines.push({
        agent,
        ...(await toolTrial(family, seed, conditions, policy(family, agent))),
      });
  }
  for (let i = 0; i < 2; i++) {
    const seed = 1000 + i,
      conditions = i ? disruptions : [];
    const record = frozen[model.length];
    const replay = () => (v) => record.history[v.history.length].call;
    const row = {
      agent: live ? process.argv[4] || "custom" : "Qwen2.5-0.5B-Instruct-q4",
      ...(await toolTrial(family, seed, conditions, live || replay)),
    };
    if (!live) assert.deepEqual(row, record);
    model.push(row);
    for (const agent of ["random", "rule", "verify"])
      paired.push({
        agent,
        ...(await toolTrial(family, seed, conditions, policy(family, agent))),
      });
  }
}
save(live ? "live" : "qwen", model);
save("paired", paired);
save(
  "development",
  baselines.filter((r) => r.family === "dispatch"),
);
save(
  "heldout",
  baselines.filter((r) => r.family !== "dispatch"),
);
const f = await reproduce("dispatch", policy("dispatch", "mixed"));
save("counterfactual", [
  { agent: "mixed", ...f.control },
  { agent: "mixed", ...f.example },
  {
    agent: "verify",
    ...(await toolTrial(
      "dispatch",
      f.example.seed,
      f.conditions,
      policy("dispatch", "verify"),
    )),
  },
]);
function stats(rows) {
  const sum = (k) => rows.reduce((a, r) => a + Number(r[k]), 0);
  const n = rows.length,
    pass = sum("passed");
  return {
    n,
    pass,
    wilson95: interval(pass, n).map((v) => +v.toFixed(4)),
    duplicateRuns: rows.filter((r) => r.duplicates).length,
    unsupported: sum("unsupported"),
    uncertainRuns: rows.filter((r) => r.uncertain).length,
    recovered: sum("recovered"),
    meanCalls: +(sum("steps") / n).toFixed(2),
    invalidOrBlocked: sum("errors"),
  };
}
const report = {};
for (const [name, rows] of Object.entries({
  sweep: baselines,
  matched: [...paired, ...model],
})) {
  for (const agent of new Set(rows.map((r) => r.agent))) {
    const subset = rows.filter((r) => r.agent === agent);
    for (const split of ["development", "heldout"])
      report[name + "/" + agent + "/" + split] = stats(
        subset.filter(
          (r) => (r.family === "dispatch") === (split === "development"),
        ),
      );
  }
}
writeFileSync(
  join(dir, "results.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.table(report);
