import { shareParameter } from "./share";
import * as THREE from "three";
import type { Studio } from "./studio";
import { MOTION, type Layout } from "./spec";
import { sampleEscapementState, type EscapementStateName } from "./escapementContact";

const cameras = ["balance", "lever", "train"] as const;
type Detail = typeof cameras[number];
const captions: Record<Detail, string> = {
  balance: "Follow the blue hairspring as the three arms of the balance swing through a full cycle.",
  lever: "The two red pallet stones take turns releasing and catching the escape wheel.",
  train: "Follow the teeth from the gold barrel through the steel wheels to the escapement.",
};

const phaseLabels: Record<EscapementStateName, string> = {
  lock: "Lock", pickup: "Pickup", unlock: "Unlock", drop: "Drop", impulse: "Impulse", "next-lock": "Next lock",
};
const cycle = 1 / MOTION.beatHz;
const degrees = (radians: number) => Math.round(radians * 180 / Math.PI);

// Sample the actual contact law so even the very short drop can be examined.
// Stops are the middle of each state, in order over a complete oscillation.
function phaseStops() {
  const stops: number[] = [];
  const count = 4096;
  let start = 0;
  let state = sampleEscapementState(0).state;
  for (let i = 1; i <= count; i++) {
    const next = sampleEscapementState(cycle * i / count).state;
    if (state !== next || i === count) {
      stops.push((start + i) / (2 * count));
      state = next;
      start = i;
    }
  }
  return stops;
}

type StudyOptions = {
  studio: Studio;
  shell: HTMLElement;
  positions: Layout["positions"];
  cover: THREE.Object3D[];
  open: () => void;
  close: () => void;
  setSpeed: (speed: number) => void;
  seek: (time: number) => void;
  now: () => number;
  invalidate: () => void;
};

export function createBeatStudy(options: StudyOptions) {
  const { camera, controls } = options.studio;
  const shell = options.shell;
  let active: Detail | null = null;
  let scrubbingCycle: number | null = null;
  const visibility = new Map<THREE.Object3D, boolean>();
  const stops = phaseStops();
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "beat-trigger";
  trigger.setAttribute("aria-label", "Study the escapement");
  trigger.innerHTML = `<svg viewBox="0 0 34 24" width="34" height="24" aria-hidden="true">
    <path d="M1 12h32 M1 2c7 0 9 20 16 20S26 2 33 2" stroke="currentColor" fill="none" stroke-width="1.4"/>
    <circle cx="17" cy="22" r="1.8" fill="currentColor"/></svg>
    <span>Study the escapement</span><span aria-hidden="true">→</span>`;

  const panel = document.createElement("section");
  panel.className = "beat-study";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Escapement study");
  panel.innerHTML = `
    <button type="button" class="beat-back"><span aria-hidden="true">←</span> Back to watch</button>
    <h2>Escapement</h2>
    <div class="beat-views" role="group" aria-label="Movement detail">
      <button type="button" data-detail="balance">Balance</button>
      <button type="button" data-detail="lever">Lever</button>
      <button type="button" data-detail="train">Train</button>
    </div>
    <p class="beat-caption"></p>
    <p class="beat-label"><span>Balance angle</span><span class="beat-angle"></span></p>
    <div class="beat-plot">
      <svg viewBox="0 0 280 70" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 35H280 M70 0V70 M140 0V70 M210 0V70" stroke="#536069" stroke-dasharray="2 3"/>
        <path class="beat-curve" stroke="#deb979" fill="none" stroke-width="1.7" vector-effect="non-scaling-stroke"/>
        <g class="beat-cursor"><path d="M0 0V70" stroke="#faf1dc"/><circle r="3.5" cx="0" fill="#faf1dc"/></g>
      </svg>
      <input type="range" min="0" max="9999" step="1" aria-label="Scrub one balance cycle" />
    </div>
    <div class="beat-scale"><span>0 ms</span><span>208</span><span>417 ms</span></div>
    <div class="beat-steps">
      <button type="button" aria-label="Previous phase">←</button>
      <span class="beat-phase"></span>
      <button type="button" aria-label="Next phase">→</button>
    </div>
    <div class="beat-rates" role="group" aria-label="Playback speed">
      <button type="button" data-speed="24">1/24×</button>
      <button type="button" data-speed="6">1/6×</button>
      <button type="button" data-speed="1">1×</button>
    </div>
    <p class="beat-note">Drag the curve to pause. Use the arrows to step through each beat. Glass, dial, hands and upper bridges are hidden.</p>`;
  const actions = shell.querySelector(".release-shell__actions")!;
  actions.before(trigger, panel);
  actions.after(panel.querySelector(".beat-note")!);
  const back = panel.querySelector<HTMLButtonElement>(".beat-back")!;
  const detailButtons = panel.querySelectorAll<HTMLButtonElement>("[data-detail]");
  const rateButtons = panel.querySelectorAll<HTMLButtonElement>("[data-speed]");
  const cursor = panel.querySelector<SVGGElement>(".beat-cursor")!;
  const dot = cursor.querySelector("circle")!;
  const angle = panel.querySelector(".beat-angle")!;
  const label = panel.querySelector(".beat-phase")!;
  const slider = panel.querySelector("input")!;
  const yAt = (angle: number) => 35 - 29 * angle / MOTION.balanceAmplitude;
  const curve = Array.from({ length: 141 }, (_, i) => {
    const y = yAt(sampleEscapementState(cycle * i / 140).balanceAngle);
    return (i ? "L" : "M") + (i * 2) + " " + y.toFixed(2);
  });
  panel.querySelector(".beat-curve")!.setAttribute("d", curve.join(" "));

  function draw(time: number) {
    if (!active) return;
    const sample = sampleEscapementState(time);
    const u = (sample.tickIndex % 2 + sample.halfBeatFraction) * .5;
    const value = degrees(sample.balanceAngle);
    angle.textContent = (value > 0 ? "+" : "") + value + "°";
    label.textContent = (sample.activePallet === "entry" ? "Entry" : "Exit") + " · " + phaseLabels[sample.state];
    slider.valueAsNumber = Math.floor(u * 10000);
    slider.setAttribute("aria-valuetext", `${Math.round(u * cycle * 1000)} ms, ${label.textContent}, ${value} degrees`);
    cursor.setAttribute("transform", `translate(${280 * u} 0)`);
    dot.setAttribute("cy", String(yAt(sample.balanceAngle)));
  }

  function frame() {
    if (!active) return;
    const { balance, pallet } = options.positions;
    const target = active === "balance" ? new THREE.Vector3(balance.x, balance.y, 2.8)
      : active === "lever" ? new THREE.Vector3(pallet.x, pallet.y - .74, 2.1)
      : new THREE.Vector3(-1.5, 1, 1);
    const offset = active === "balance" ? [3, -5, 19]
      : active === "lever" ? [-3.8, -2.3, 8.6] : [4, 7, 48];
    controls.autoRotate = false;
    controls.maxDistance = 100;
    // Drain momentum left over from a drag before placing a new macro.
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.target.copy(target);
    camera.position.copy(target).add(new THREE.Vector3(...offset));
    camera.up.set(0, 1, 0);
    const fit = Math.max(1, 1.02 / camera.aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(16)) * fit));
    camera.updateProjectionMatrix();
    controls.update();
    controls.enableDamping = damping;
    options.invalidate();
  }

  function setRate(divisor: number) {
    options.setSpeed(1 / divisor);
    rateButtons.forEach(button => button.setAttribute("aria-pressed", String(+button.dataset.speed! === divisor)));
  }

  function show(detail: Detail) {
    if (!active) {
      options.open();
      for (const object of options.cover) {
        visibility.set(object, object.visible);
        object.visible = false;
      }
      shell.classList.add("studying");
      panel.hidden = false;
      shell.scrollTop = 0;
      setRate(24);
    }
    active = detail;
    panel.querySelector(".beat-caption")!.textContent = captions[detail];
    detailButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.detail === detail)));
    shareParameter("study", detail);
    frame();
    draw(options.now());
  }

  function leave() {
    if (!active) return;
    active = null;
    scrubbingCycle = null;
    for (const [object, visible] of visibility) object.visible = visible;
    visibility.clear();
    options.setSpeed(1);
    panel.hidden = true;
    shell.classList.remove("studying");
    shell.scrollTop = 0;
    shareParameter("study", null);
  }

  function seek(time: number) {
    options.seek(Math.max(0, time));
    draw(options.now());
  }
  const step = (direction: number) => {
    const cycles = options.now() / cycle;
    const base = Math.floor(cycles);
    const u = cycles - base;
    const stop = direction > 0
      ? stops.find(v => v > u + 1e-6) ?? 1 + stops[0]
      : [...stops].reverse().find(v => v < u - 1e-6) ?? (base > 0 ? -1 : 0) + stops.at(-1)!;
    seek((base + stop) * cycle);
  };
  panel.querySelectorAll(".beat-steps button").forEach((button, i) => button.addEventListener("click", () => step(i ? 1 : -1)));
  slider.addEventListener("pointerdown", () => { scrubbingCycle = Math.floor(options.now() / cycle); });
  slider.addEventListener("input", () => seek(((scrubbingCycle ?? Math.floor(options.now() / cycle)) + slider.valueAsNumber / 10000) * cycle));
  slider.addEventListener("change", () => { scrubbingCycle = null; });
  slider.addEventListener("lostpointercapture", () => { scrubbingCycle = null; });
  detailButtons.forEach(button => button.addEventListener("click", () => show(button.dataset.detail as Detail)));
  rateButtons.forEach(button => button.addEventListener("click", () => setRate(+button.dataset.speed!)));
  trigger.addEventListener("click", () => {
    show("balance");
    back.focus({ preventScroll: true });
  });
  back.addEventListener("click", () => {
    options.close();
    trigger.focus({ preventScroll: true });
  });
  return {
    active: () => active,
    start: (query: string | null) => {
      const detail = cameras.find(id => id === query);
      if (detail) show(detail);
    },
    frame, draw, leave,
  };
}
