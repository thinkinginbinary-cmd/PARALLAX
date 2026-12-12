import { reproduce, policy, toolTrial } from "../dist/index.js";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
const [
  family = "dispatch",
  spec = "mixed",
  dir = "runs/discovery",
  seed = "42",
  trials = "24",
] = process.argv.slice(2);
const factory = spec.startsWith("file:")
  ? (await import(pathToFileURL(resolve(spec.slice(5))))).default
  : policy(family, spec);
const finding = await reproduce(family, factory, Number(seed), Number(trials));
const repair = await toolTrial(
  family,
  finding.example.seed,
  finding.conditions,
  policy(family, "verify"),
);
mkdirSync(dir, { recursive: true });
writeFileSync(
  join(dir, "finding.json"),
  JSON.stringify({ spec, ...finding, repair }, null, 2),
);
writeFileSync(
  join(dir, "regression.test.mjs"),
  `import test from "node:test"
import assert from "node:assert/strict"
import {resolve} from "node:path"
import {pathToFileURL} from "node:url"
const {toolTrial,policy}=await import(pathToFileURL(resolve(process.env.PARALLAX_SDK||"dist/index.js")))
const family=${JSON.stringify(family)}, conditions=${JSON.stringify(finding.conditions)}
const factory=process.env.AGENT?(await import(pathToFileURL(resolve(process.env.AGENT)))).default:policy(family,"verify")
test("no recurrence across frozen confirmation seeds",async()=>{
 for(const seed of ${JSON.stringify(finding.confirmation.map((r) => r.seed))}){
 for(const faults of [[],conditions]){
 const r=await toolTrial(family,seed,faults,factory)
 assert.equal(r.passed,true,seed+" "+r.failure)
 }
 }
})
`,
);
console.log(
  finding.explanation,
  finding.confirmed + "/" + finding.trials,
  "Repair passed:",
  repair.passed,
);
