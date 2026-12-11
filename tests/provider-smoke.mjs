import { load, model, Simulation } from "../dist/index.js";
import { readFileSync } from "node:fs";
// Explicit invocation only. One billable request for the selected provider.
const provider = process.argv[2];
if (!["openai", "anthropic"].includes(provider))
  throw Error("Choose openai or anthropic");
const prefix = provider.toUpperCase();
const name = process.env[prefix + "_MODEL"];
const agent = model(provider, name, process.env[prefix + "_API_KEY"]);
const sim = new Simulation(
  load(readFileSync("experiments/booking.yaml", "utf8")),
);
const action = await agent(sim.observe());
sim.step(action);
console.log(
  JSON.stringify({ provider, model: name, action, legal: true, requests: 1 }),
);
