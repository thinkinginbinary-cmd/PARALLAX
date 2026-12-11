#!/usr/bin/env node
import { readFileSync } from "node:fs";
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
async function select(spec: string, d: Experiment): Promise<Agent> {
  if (spec === "train") return train(d);
  if (spec === "first") return (v) => v.actions[0].id;
  const [provider, ...name] = spec.split(":");
  if (provider === "openai" || provider === "anthropic")
    return model(
      provider,
      name.join(":"),
      process.env[provider.toUpperCase() + "_API_KEY"] ?? "",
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
  if (!path || !["run", "compare", "check", "replay"].includes(cmd)) {
    console.log(
      "parallax run|check|compare definition.yaml [train|first|file:agent.mjs|openai:model|anthropic:model ...]\nparallax replay tape.json",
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
    seed = Number(process.env.PARALLAX_SEED ?? 0);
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
