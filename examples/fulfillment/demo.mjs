import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import {
  recordRuntime,
  replayRuntime,
  saveTrace,
  loadTrace,
  discoverRuntime,
  freezeRuntime,
  compareFrozen,
  runtimeRegression,
} from "../../dist/index.js";
import { worker, client, openOrders } from "./app.mjs";
import { start } from "./server.mjs";
import { makeVariant, routes } from "./replay.mjs";

const dir = resolve(process.argv[2] || "runs/fulfillment");
mkdirSync(dir, { recursive: true });
const path = (name) => join(dir, name);
const write = (file, data) => writeFileSync(path(file), data);
const service = await start(path("orders.sqlite"));
const versions = {
  agent: "original",
  model: "local-rule-v1",
  tools: "retry-key-v1",
  prompt: "none",
};
try {
  assert.equal(service.count(), 0, "Use a fresh output directory");
  const r = recordRuntime({
    versions,
    routes: routes(service.origin),
    fields: [
      "requestKey",
      "count",
      "accepted",
      "run",
      "type",
      "properties",
      "status",
    ],
  });
  const fulfill = worker(client(service.origin, r.fetch));
  const wrapped = r.tool(
    "fulfill",
    { type: "object", properties: { run: { type: "integer" } } },
    async (args) => ({ status: await fulfill(args) }),
  );
  assert.deepEqual(await wrapped({ run: 42 }), { status: "fulfilled" });
  assert.equal(service.count(), 1);
  assert.equal(service.hits(), 2);
  saveTrace(path("trace.json"), r.trace());
} finally {
  await service.close();
}
const persisted = openOrders(path("orders.sqlite"));
assert.equal(persisted.count(), 1);
persisted.close();
const trace = loadTrace(path("trace.json"));
const strict = replayRuntime(trace);
assert.deepEqual(await strict.tool("fulfill")({ run: 42 }), {
  status: "fulfilled",
});
strict.assertConsumed();
const baseline = makeVariant(trace, "original"),
  candidate = makeVariant(trace, "fixed");
const result = await discoverRuntime(trace, baseline);
const frozen = await freezeRuntime(result.plans, baseline);
write("baseline.json", JSON.stringify(frozen, null, 2));
const report = await compareFrozen(frozen, candidate);
write("discovery.json", JSON.stringify(result, null, 2));
write("comparison.json", JSON.stringify(report, null, 2));
write("regression.test.mjs", runtimeRegression(result.plans));
function local(file) {
  const spec = relative(
    dir,
    resolve(dirname(fileURLToPath(import.meta.url)), file),
  )
    .split("\\")
    .join("/");
  return JSON.stringify("./" + spec);
}
write(
  "harness.mjs",
  `import {loadTrace} from ${local("../../dist/index.js")}
import {makeVariant} from ${local("replay.mjs")}
import {fileURLToPath} from "node:url"
const tape=loadTrace(fileURLToPath(new URL("trace.json",import.meta.url)))
export const variant=name=>makeVariant(tape,name)
`,
);
assert.equal(result.confirmed, 12);
assert.equal(report.resolved, 12);
assert.equal(report.introduced, 0);
const pair = report.rows.find((row) => row.status === "resolved");
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const lane = (name, row) =>
  `<section><h2>${name}</h2><ol>${row.steps.map((s) => "<li>" + escape(s) + "</li>").join("")}</ol><strong class="${row.passed ? "pass" : "fail"}">${escape(row.failure || "Exactly one order")}</strong></section>`;
write(
  "timeline.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Ghoststar · Order recovery</title><style>body{background:#e9e6df;color:#171917;max-width:960px;margin:6vh auto;padding:1rem;font:16px/1.6 system-ui}h1,h2{font:normal clamp(24px,4vw,46px) Georgia}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:1px;background:#171917;border:1px solid}section{background:#e9e6df;padding:1rem}li{font:15px/2 monospace;border-top:1px solid #aaa}strong{display:block;padding:1rem;background:#d4d0c7}.fail{color:#872e17}.pass{color:#334b40}</style><header>Ghoststar / RUNTIME · SEED ${pair.before.seed}</header><h1>One job, two orders</h1><p>A successful write loses its reply. The second read returns the earlier empty ledger. A fresh request key creates a second order. Reusing the key lets SQLite reject the duplicate.</p><main>${lane("Verify and retry", pair.before)}${lane("Reuse the key", pair.after)}</main><p>${report.resolved} resolved · ${report.introduced} introduced · ${report.unchanged} unchanged controls</p></html>`,
);
console.log({
  events: trace.events.length,
  conditions: result.conditions,
  confirmed: result.confirmed,
  resolved: report.resolved,
  introduced: report.introduced,
  dir,
});
