import optimistic from "./optimistic.mjs";
import resilient from "./resilient.mjs";
import { random } from "../dist/index.js";
// Reuse the same random draw for each pair, resetting state per episode.
export function createAgent(seed) {
  return random(seed)() < 0.5 ? optimistic : resilient;
}
