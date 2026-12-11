import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--disable-gpu"],
});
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
  await p.goto(pathToFileURL("public/index.html").href);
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
  assert.equal(dl.suggestedFilename(), "booking.parallax.json");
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
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
