import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const folder = mkdtempSync(join(tmpdir(), "parallax-install-"));
try {
  const [pack] = JSON.parse(
    execFileSync(
      "npm",
      ["pack", "--ignore-scripts", "--json", "--pack-destination", folder],
      { encoding: "utf8" },
    ),
  );
  assert.ok(
    !pack.files.some((f) => /(\.key|\.env|\.pem|\.npmrc)$/.test(f.path)),
  );
  writeFileSync(
    join(folder, "package.json"),
    '{"private":true,"type":"module"}',
  );
  const run = (cmd, args) =>
    execFileSync(cmd, args, { cwd: folder, encoding: "utf8" });
  run("npm", [
    "install",
    "--ignore-scripts",
    "--no-fund",
    "--no-audit",
    "./" + pack.filename,
  ]);
  const cli = join(folder, "node_modules/.bin/parallax");
  const report = JSON.parse(
    run(cli, [
      "check",
      "node_modules/parallax-lab/experiments/booking.yaml",
      "train",
    ]),
  );
  assert.equal(report.robust, true);
  run("node", [
    "--input-type=module",
    "-e",
    `import {Simulation,keys,recordRuntime,replayRuntime} from 'parallax-lab'
    import assert from 'node:assert/strict'
    await keys()
    const rec=recordRuntime({versions:{agent:'app',model:'local',prompt:'p1',tools:'v1'},fields:['n']})
    await rec.tool('double',{},({n})=>({n:n*2}))({n:3})
    const player=replayRuntime(rec.trace())
    assert.deepEqual(await player.tool('double')({n:3}),{n:6})
    player.assertConsumed()`,
  ]);
  const version = JSON.parse(
    readFileSync(
      join(folder, "node_modules/parallax-lab/package.json"),
      "utf8",
    ),
  ).version;
  console.log(
    "Clean SDK and CLI installation passed",
    version,
    pack.size,
    "bytes",
  );
} finally {
  rmSync(folder, { recursive: true, force: true });
}
