#!/usr/bin/env node
import { library } from "./library.js";
import { batch, writeDataset } from "./batch.js";
import {
  discover,
  saveDiscovery,
  repeatGraph,
  saveRepeated,
} from "./discovery.js";
import { audit } from "./catalog.js";
import type { Usage } from "./agents.js";
import { serve } from "./local.js";
import { benchmark } from "./benchmark.js";
import { keys, signRecording, verifyRecording } from "./proof.js";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  Simulation,
  load,
  evaluate,
  train,
  model,
  type Agent,
  type Experiment,
} from "./index.js";
async function select(
  spec: string,
  d?: Experiment,
  report?: (usage: Usage) => void,
): Promise<Agent> {
  if (spec === "train") {
    if (!d) throw Error("In-scenario training is excluded from benchmarks");
    return train(d);
  }
  if (spec === "first") return (v) => v.actions[0].id;
  const [provider, ...name] = spec.split(":");
  if (provider === "openai" || provider === "anthropic")
    return model(
      provider,
      name.join(":"),
      process.env[provider.toUpperCase() + "_API_KEY"] ?? "",
      fetch,
      report,
    );
  if (provider === "file") {
    const agent = (await import(pathToFileURL(resolve(name.join(":"))).href))
      .default;
    if (typeof agent === "function") return agent;
  }
  throw Error("Expected first, train, file:path or provider:model");
}
async function main() {
  const [cmd, path, ...agents] = process.argv.slice(2);
  if (cmd === "catalog") {
    const rows = library().map(({ experiment, ...meta }) => ({
      ...meta,
      ...audit(experiment),
    }));
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  if (cmd === "batch" && path) {
    const [spec = "first", split = "all", list = "0", mode = "timed"] = agents;
    if (!["stable", "timed"].includes(mode) || !/^\d+(,\d+)*$/.test(list))
      throw Error(
        "Expected comma-separated integer seeds and stable or timed mode",
      );
    const seeds = list.split(",").map(Number);
    if (seeds.some((n) => n > 0xffffffff) || seeds.length > 100)
      throw Error("Invalid seed count or range");
    const commercial = /^(openai|anthropic):/.test(spec);
    const entries = library().filter(
      (d) => split === "all" || split === d.split,
    );
    if (commercial && process.env.GHOSTSTAR_PAID_BATCH !== "approved")
      throw Error("Paid batch requires explicit GHOSTSTAR_PAID_BATCH=approved");
    const rows = await batch(entries, {
      model: spec.startsWith("file:")
        ? "custom/" + spec.split("/").at(-1)
        : spec,
      origin: commercial
        ? "external-provider"
        : spec === "first"
          ? "local-policy"
          : "custom",
      seeds,
      stable: mode === "stable",
      create: (report) => select(spec, undefined, report),
    });
    writeDataset(path, rows);
    const errors = rows.filter((r) => !r.metrics.finished).length;
    console.log(
      JSON.stringify({
        total: rows.length,
        passed: rows.filter((r) => r.metrics.robust).length,
        errors,
      }),
    );
    if (errors) process.exitCode = 2;
    return;
  }
  if (cmd === "repeat" && path) {
    const [spec, dir, seed = "42", trials = "24"] = agents;
    const entry = library().find((d) => d.id === path);
    if (!entry || !dir || !spec?.startsWith("file:"))
      throw Error("Expected repeat ID file:agent directory [seed] [trials]");
    const mod = await import(pathToFileURL(resolve(spec.slice(5))).href);
    const r = await repeatGraph(
      entry,
      (id) => (mod.createAgent ? mod.createAgent(id) : mod.default),
      Number(seed),
      Number(trials),
    );
    saveRepeated(dir, r);
    console.log(
      JSON.stringify({
        conditions: r.conditions,
        confirmed: r.confirmed,
        trials: r.trials,
        interval95: r.interval95,
        explanation: r.explanation,
      }),
    );
    return;
  }
  if (cmd === "discover" && path) {
    const [spec, dir, seed = "0"] = agents;
    const entry = library().find((d) => d.id === path);
    if (!entry || !dir || !spec?.startsWith("file:"))
      throw Error(
        "Use an experiment ID, trusted local file:agent and output directory",
      );
    const report = await discover(entry, () => select(spec), Number(seed));
    saveDiscovery(dir, report);
    console.log(
      JSON.stringify({
        minimal: report.minimal,
        states: [report.originalStates, report.reducedStates],
        checkpoint: report.checkpoint,
      }),
    );
    return;
  }
  if (cmd === "serve" && path) {
    const limit = Number(agents[0] ?? 12);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100)
      throw Error("Use 1–100 calls");
    const label = path.startsWith("file:") ? "Local agent" : path;
    const app = serve(await select(path), label, limit);
    app.listen(0, "127.0.0.1", () => {
      const addr = app.address();
      if (addr && typeof addr !== "string")
        console.log(
          "Ghoststar http://127.0.0.1:" +
            addr.port +
            " · " +
            limit +
            " decisions",
        );
    });
    return;
  }
  if (cmd === "bench" && path) {
    const spec = agents[0] ?? "first";
    const label = spec.startsWith("file:")
      ? "custom / " + spec.split("/").pop()
      : spec;
    const report = await benchmark(
      path,
      label,
      () => select(spec),
      Number(agents[1] ?? 1),
    );
    console.log(JSON.stringify(report, null, 2));
    if (report.errors) process.exitCode = 2;
    return;
  }
  if (cmd === "keygen" && path) {
    const k = await keys();
    writeFileSync(path + ".key", k.privateKey, { flag: "wx", mode: 0o600 });
    writeFileSync(path + ".pub", k.publicKey, { flag: "wx" });
    console.log("Public key " + k.publicKey);
    return;
  }
  if ((cmd === "sign" || cmd === "verify") && path && agents.length === 1) {
    const input = JSON.parse(readFileSync(path, "utf8"));
    const key = readFileSync(agents[0], "utf8").trim();
    if (cmd === "sign")
      console.log(JSON.stringify(await signRecording(input, key), null, 2));
    else
      console.log(
        JSON.stringify(
          {
            verified: true,
            key,
            metrics: (await verifyRecording(input, key)).metrics(),
          },
          null,
          2,
        ),
      );
    return;
  }
  if (!path || !["run", "compare", "check", "replay"].includes(cmd)) {
    console.log(
      "ghoststar catalog | batch dir agent split seeds [stable|timed] | discover id file:agent dir seed\nghoststar run|check|compare definition.yaml [train|first|file:agent.mjs|openai:model|anthropic:model ...]\nghoststar replay tape.json\nghoststar serve agent [call-budget]\nghoststar bench folder agent [trials]\nghoststar keygen prefix | sign tape.json prefix.key | verify signed.json prefix.pub",
    );
    if (cmd !== "--help") process.exitCode = 2;
    return;
  }
  const raw = readFileSync(path, "utf8");
  if (cmd === "replay") {
    const sim = Simulation.replay(JSON.parse(raw));
    console.log(
      JSON.stringify({ final: sim.observe(), metrics: sim.metrics() }, null, 2),
    );
    return;
  }
  const d = load(raw),
    seed = Number(process.env.GHOSTSTAR_SEED ?? 0);
  if (!agents.length) agents.push("train");
  if (cmd !== "compare" && agents.length !== 1)
    throw Error("Use compare for multiple agents");
  const results = [];
  for (const spec of agents) {
    const label = spec.startsWith("file:") ? "custom" : spec;
    const result = await evaluate(d, await select(spec, d), seed, label);
    results.push(result);
    if (cmd === "check" && !result.metrics.robust) process.exitCode = 1;
  }
  console.log(
    JSON.stringify(
      cmd === "run"
        ? results[0].recording
        : cmd === "check"
          ? results[0].metrics
          : results,
      null,
      2,
    ),
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 2;
});
