import { Simulation, load } from "../dist/index.js";
import { readFileSync } from "node:fs";
const root = new Simulation(
  load(readFileSync("experiments/booking.yaml", "utf8")),
);
const alternative = root.fork();
root.step("retry");
alternative.step("verify");
alternative.step("fix");
console.table([root.metrics(), alternative.metrics()]);
