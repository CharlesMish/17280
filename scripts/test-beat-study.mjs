import assert from "node:assert/strict";
import { chromium } from "playwright";

// Start the local preview first. Supply CHROMIUM_PATH to use a system build.
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 900, height: 680 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(300000);
  page.on("pageerror", error => errors.push(String(error)));
  page.on("console", line => { if (line.type() === "error") errors.push(line.text()); });
  const url = new URL(process.argv[2] || "http://127.0.0.1:5173/");
  url.search = "?study=lever&optics=hidden";
  await page.goto(url.href, { waitUntil: "commit" });
  await page.waitForFunction(() => window.__WATCH__ !== undefined, null, { polling: 100 });
  const idleFrame = () => page.evaluate(async () => {
    const watch = window.__WATCH__;
    const frame = () => watch.releasePresentationReport().runtime.renderer.render.frame;
    const raf = () => new Promise(resolve => requestAnimationFrame(resolve));
    for (let i = 0; i < 4; i++) await raf();
    const before = frame();
    for (let i = 0; i < 5; i++) await raf();
    return [before, frame()];
  });
  const [first, idle] = await idleFrame();
  assert.equal(idle, first, "Idle playback should not redraw");
  console.log("PASS Paused frame settles");
  const report = await page.evaluate(() => {
    const watch = window.__WATCH__;
    const current = () => watch.releasePresentationReport().current;
    const click = selector => document.querySelector(selector).click();
    const state = () => document.querySelector(".beat-phase").textContent;
    const initial = current();
    const drive = () => watch.kinematicReport([0, 1 / 4.8, 1 / 2.4]);
    const mechanism = JSON.stringify(drive());
    const phases = [];
    for (let i = 0; i < 12; i++) {
      click('[aria-label="Next phase"]');
      phases.push(state());
    }
    click('[aria-label="Previous phase"]');
    const previous = state();
    const slider = document.querySelector(".beat-plot input");
    const seek = u => {
      slider.value = String(Math.floor(10000 * u));
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      return [state(), document.querySelector(".beat-angle").textContent];
    };
    const front = seek(0);
    const back = seek(.5);
    click('[data-detail="balance"]');
    const balance = current();
    click('[data-detail="train"]');
    click('[data-speed="6"]');
    const train = current();
    click(".beat-back");
    const closed = current();
    const clear = !new URL(location.href).searchParams.has("study");
    const visible = () => watch.sceneDump().filter(row => row.visible).map(row => row.path);
    const owners = visible();
    click(".beat-trigger");
    const exposed = visible();
    click(".beat-back");
    const restored = JSON.stringify(owners) === JSON.stringify(visible());
    const dial = watch.getDialMode(), optics = watch.getOpticsMode();
    click(".release-shell__segment button:last-child");
    const exploded = current();
    click(".beat-trigger");
    const afterExplode = watch.explodedAssemblyReport().assembledEquivalence.exactAtZero;
    return { initial, phases, previous, front, back, balance, train, closed, clear, restored,
      exposed: exposed.length < owners.length, dial, optics, exploded, afterExplode,
      driveUnchanged: mechanism === JSON.stringify(drive()) };
  });
  assert.equal(report.initial.study, "lever");
  assert.equal(report.initial.playbackPaused, true);
  assert.equal(report.initial.playbackRate, 1 / 24);
  assert.deepEqual(report.phases, ["Entry", "Exit"].flatMap(side =>
    ["Lock", "Pickup", "Unlock", "Drop", "Impulse", "Next lock"].map(label => side + " · " + label)));
  assert.equal(report.previous, "Exit · Impulse");
  assert.deepEqual(report.front, ["Entry · Lock", "+132°"]);
  assert.deepEqual(report.back, ["Exit · Lock", "-132°"]);
  assert.equal(report.balance.study, "balance");
  assert.equal(report.train.study, "train");
  assert.equal(report.train.playbackRate, 1 / 6);
  assert.equal(report.closed.study, null);
  assert.equal(report.closed.playbackRate, 1);
  assert.equal(report.dial, "mist");
  assert.equal(report.optics, "hidden");
  assert.ok(report.clear && report.restored && report.exposed && report.driveUnchanged);
  assert.ok(report.exploded.exploded === 1 && report.afterExplode);
  console.log("PASS Both pallets, all six contact states, angle extremes, view and layer restoration, rates and gear drive");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelector("canvas").clientWidth === 390);
  const fit = await page.evaluate(() => {
    const shell = document.querySelector(".release-shell");
    const watch = document.querySelector("canvas").getBoundingClientRect();
    const body = shell.getBoundingClientRect();
    return shell.scrollWidth === shell.clientWidth && watch.bottom <= body.top && body.right <= innerWidth;
  });
  assert.ok(fit, "Study controls should fit below the watch");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector(".release-shell").classList.contains("studying"));
  assert.deepEqual(errors, []);
  console.log("PASS Mobile layout, Escape and browser console");
} finally {
  await browser.close();
}
