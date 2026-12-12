import { build } from "esbuild";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { load, evaluate, train } from "./dist/index.js";
const cases = [];
for (const file of readdirSync("experiments").sort()) {
  const def = load(readFileSync("experiments/" + file, "utf8"));
  const baseline = await evaluate(
    def,
    train(def),
    0,
    "Q-learning · 160 episodes",
  );
  cases.push(baseline.recording);
}
mkdirSync("public", { recursive: true });
for (const file of ["index.html", "instrument.css", "city.js"])
  copyFileSync("web/" + file, "public/" + file);
await build({
  entryPoints: ["web/play.js"],
  outfile: "public/play.js",
  bundle: true,
  minify: true,
  target: "es2022",
  define: {
    TEMPLATE: JSON.stringify(
      load(readFileSync("examples/dispatch.yaml", "utf8")),
    ),
    ENCODER: readFileSync("benchmarks/gallery.json", "utf8"),
    BUILTINS: JSON.stringify(cases),
  },
});
copyFileSync("node_modules/zod/LICENSE", "public/ZOD-LICENSE.txt");

copyFileSync("node_modules/yaml/LICENSE", "public/YAML-LICENSE.txt");
for (const lib of ["curves", "hashes"])
  copyFileSync(
    "node_modules/@noble/" + lib + "/LICENSE",
    "public/" + lib + "-LICENSE.txt",
  );
