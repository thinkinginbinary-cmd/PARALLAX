import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const folder = mkdtempSync(join(tmpdir(), "ghoststar-install-"));
try {
  const [pack] = JSON.parse(
    execFileSync(
      process.execPath,
      [
        process.env.npm_execpath,
        "pack",
        "--ignore-scripts",
        "--json",
        "--pack-destination",
        folder,
      ],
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
  run(process.execPath, [
    process.env.npm_execpath,
    "install",
    "--ignore-scripts",
    "--no-fund",
    "--no-audit",
    "./" + pack.filename,
  ]);
  for (const command of ["ghoststar", "ghoststar-js"]) {
    const cli = "node_modules/.bin/" + command;
    const args = [
      "check",
      "node_modules/ghoststar/experiments/booking.yaml",
      "train",
    ];
    const output =
      process.platform === "win32"
        ? run("cmd.exe", [
            "/d",
            "/c",
            cli.replaceAll("/", "\\") + ".cmd",
            ...args,
          ])
        : run("./" + cli, args);
    assert.equal(JSON.parse(output).robust, true);
    console.log(command, "booking check passed");
  }
  run("node", [
    "--input-type=module",
    "-e",
    `import {Simulation,keys,recordRuntime,replayRuntime} from 'ghoststar'
    import assert from 'node:assert/strict'
    await keys()
    const rec=recordRuntime({versions:{agent:'app',model:'local',prompt:'p1',tools:'v1'},fields:['n']})
    await rec.tool('double',{},({n})=>({n:n*2}))({n:3})
    const player=replayRuntime(rec.trace())
    assert.deepEqual(await player.tool('double')({n:3}),{n:6})
    player.assertConsumed()`,
  ]);
  const version = JSON.parse(
    readFileSync(join(folder, "node_modules/ghoststar/package.json"), "utf8"),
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
