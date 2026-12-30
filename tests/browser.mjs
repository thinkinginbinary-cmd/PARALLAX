import { keys, signRecording, Simulation } from "../dist/index.js";
import { serve } from "../dist/local.js";
import { once } from "node:events";
import { chromium, firefox, webkit } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";

import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
const engine = process.env.BROWSER || "chromium";
const browser = await { chromium, firefox, webkit }[engine].launch(
  engine === "chromium"
    ? {
        executablePath: process.env.CHROME,
        args: ["--disable-gpu"],
      }
    : {},
);
const server = serve((v) => v.actions[0].id, "Test policy", 2).listen(
  0,
  "127.0.0.1",
);
await once(server, "listening");
const dir = process.env.MEDIA;
if (dir) mkdirSync(dir, { recursive: true });
try {
  const ctx = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: 1250, height: 1010 },
    reducedMotion: "reduce",
  });
  const p = await ctx.newPage(),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(5000);
  await p.goto("http://127.0.0.1:" + server.address().port);
  const click = (s) => p.locator(s).click(),
    key = (s) => p.keyboard.press(s);
  const capture = async (name) => {
    if (dir)
      await p.screenshot({ path: dir + "/" + name + ".png", fullPage: true });
  };
  const check = async () =>
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "horizontal overflow",
    );
  await capture("start");
  const axe = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  console.log(
    "axe",
    axe.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  );
  assert.equal(axe.violations.length, 0);
  assert.equal(await p.locator("#launchFilm").getAttribute("src"), null);
  await click("#orderCase");
  assert.match(await p.innerText("#orders"), /12 of 12/);
  await key("Escape");
  for (const [id, title] of [
    ["refund", "The Invisible Refund"],
    ["calendar", "The Broken Calendar"],
    ["meeting", "The Endless Meeting"],
    ["booking", "Schrödinger’s Booking"],
  ]) {
    await click('.field [data-lab="' + id + '"]');
    assert.equal(await p.textContent("h1"), title);
  }
  await click("#discover");
  await p.locator("#raceResult").waitFor({ state: "visible" });
  assert.match(await p.innerText("#raceReport"), /14 of 24/);
  await click("#raceTest");
  await p.getByText(/Verification-first passed 24/).waitFor();
  await capture("discovery");
  await p.locator("#raceStep").focus();
  await key("Home");
  assert.doesNotMatch(await p.innerText("#raceTracks"), /Duplicate delivery/);
  await key("End");
  assert.match(await p.innerText("#raceTracks"), /Duplicate delivery/);
  const [regression] = await Promise.all([
    p.waitForEvent("download"),
    click("#raceExport"),
  ]);
  assert.equal(regression.suggestedFilename(), "dispatch.test.mjs");
  const code = await p.inputValue("#raceCode");
  assert.match(code, /no recurrence across frozen confirmation seeds/);
  if (process.env.CI)
    assert.equal(readFileSync(await regression.path(), "utf8"), code);
  await p.setViewportSize({ width: 360, height: 760 });
  assert.ok(
    await p
      .locator("#discovery")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
  );
  await p.setViewportSize({ width: 1250, height: 1010 });
  await key("Escape");
  await click("#guide");
  await key("Escape");
  await click("#sound");
  await click("#sound");
  await click("#arena");
  await key("1");
  await capture("retry");
  await click("#undo");
  await key("4");
  await capture("records");
  await key("1");
  assert.equal(await p.textContent("#question"), "Both worlds solved");
  assert.equal(await p.locator("#results tbody tr").count(), 3);
  await capture("success");
  await p.evaluate(() => {
    const create = URL.createObjectURL;
    URL.createObjectURL = (b) => {
      window.saved = b;
      return create(b);
    };
  });
  const pending = p.waitForEvent("download");
  await click("#save");
  const dl = await pending;
  assert.equal(dl.suggestedFilename(), "booking.ghoststar.json");
  const json = await p.inputValue("#json");
  assert.equal(json, await p.evaluate(() => window.saved.text()));
  if (process.env.CI) assert.equal(await dl.failure(), null);
  await click("#export button");
  await p.locator("#file").setInputFiles({
    name: "run.json",
    mimeType: "application/json",
    buffer: Buffer.from(await p.evaluate(() => window.saved.text())),
  });
  await p.waitForFunction(
    () => document.querySelector("#branches").length === 4,
  );
  await click("#restart");
  await click("#play");
  await click("#play");
  assert.equal(await p.textContent("#play"), "Play");
  await click("#play");
  await p.waitForFunction(
    () => document.querySelector("#step").textContent === "2 / 2",
  );
  await click("summary");
  await click("ol button >> nth=1");
  assert.equal(await p.textContent("#step"), "1 / 2");
  await click("#reset");
  await key("3");
  assert.equal(await p.textContent("#elapsed"), "00:35");
  for (const width of [360, 768, 1280]) {
    await p.setViewportSize({ width, height: 900 });
    for (let i = 0; i < 7; i++) {
      await p.selectOption("#case", String(i));
      await click("#reset");
      await check();
      assert.equal(await p.locator(".drawing").count(), 2);
      const plates = await p
        .locator(".plot")
        .evaluateAll((nodes) =>
          nodes.map((el) => el.innerHTML.replaceAll(/h[AB]/g, "h")),
        );
      assert.equal(plates[0], plates[1]);
      if (width === 360 && i === 0) await capture("mobile");
      if (width === 1280 && i === 2) await capture("calendar");
      await click("#arena");
      await click(".actions button >> nth=0");
      await check();
      await p.selectOption("#branches", "1");
      assert.equal(await p.textContent("#question"), "Both worlds solved");
      await click("#compare");
      await check();
    }
  }
  await p.selectOption("#case", "0");
  await click("#reset");
  await click("#builder");
  await click("#new");
  await p.getByLabel("Experiment title").fill("Overnight dispatch");
  await capture("studio");
  await p.setViewportSize({ width: 360, height: 800 });
  await capture("studio-small");
  assert.ok(
    await p.locator("#studio").evaluate((n) => n.scrollWidth <= n.clientWidth),
  );
  await click("#code");
  const template = JSON.parse(await p.inputValue("#source"));
  await p.fill("#source", "not: valid");
  await click("#runDef");
  assert.ok(await p.textContent("#diagnostic"));
  template.nodes.start.actions[0].label = "<b>Try</b>";
  await p.fill("#source", JSON.stringify(template));
  await click("#runDef");
  assert.equal(await p.textContent("h1"), "Overnight dispatch");
  assert.equal(await p.locator(".actions b").count(), 0);
  await click(".actions button >> nth=0");
  await click("#alternatives");
  await click("#variants button >> nth=1");
  assert.equal(await p.textContent("#question"), "Both worlds solved");
  await check();
  const keypair = await keys();
  const sim = new Simulation(template);
  sim.step(template.nodes.start.actions[0].id);
  const signed = await signRecording(sim.record(), keypair.privateKey);
  async function sendTape(tape) {
    await p.locator("#file").setInputFiles({
      name: "signed.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(tape)),
    });
    await p.fill("#signer", keypair.publicKey);
    await click("#validate");
    await p.locator("#trust").waitFor({ state: "hidden" });
  }
  console.log(
    "Native Ed25519 capability:",
    await p.evaluate(async (key) => {
      try {
        await crypto.subtle.importKey(
          "raw",
          Uint8Array.from(key.match(/../g), (x) => parseInt(x, 16)),
          "Ed25519",
          false,
          ["verify"],
        );
        return true;
      } catch (e) {
        return e.name;
      }
    }, keypair.publicKey),
  );
  await sendTape(signed);
  await p.locator("#proof").waitFor({ state: "visible" });
  assert.equal(await p.textContent("#error"), "");
  signed.recording.agent = "tampered";
  await sendTape(signed);
  await p.locator("#error").waitFor({ state: "visible" });
  assert.equal(await p.textContent("#proof"), "");
  await p.setViewportSize({ width: 1250, height: 1010 });
  await p.selectOption("#case", "0");
  await click("#encoder");
  assert.ok((await p.textContent("#results")).includes("MiniLM"));
  await click("#reset");
  await click("#watch");
  await click("#play");
  assert.equal(await p.textContent("#play"), "Play");
  assert.equal(await p.isDisabled("#restart"), true);
  await click("#reset");
  await click("#ask");
  await p.waitForFunction(
    () => document.querySelector("#step").textContent === "1 / 1",
  );
  await click("#browse");
  assert.equal(await p.locator("#matches button").count(), 100);
  await p.selectOption("#difficulty", "Advanced");
  await p.selectOption("#category", "Memory failures");
  await p.selectOption("#capability", "Entity binding");
  await p.selectOption("#split", "heldout");
  assert.equal(await p.locator("#matches button").count(), 1);
  await click("#matches button");
  assert.equal(await p.textContent("h1"), "Nested Projects");
  await p.setViewportSize({ width: 360, height: 800 });
  await click("#browse");
  await click("#clear");
  await p.fill("#find", "escrow");
  assert.equal(await p.locator("#matches button").count(), 1);
  assert.ok(
    await p.locator("#catalog").evaluate((n) => n.scrollWidth <= n.clientWidth),
  );
  await click("#matches button");
  await check();
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  server.close();
  await browser.close();
}
