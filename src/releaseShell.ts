export type ReleaseLayer = {
  id: string;
  label: string;
};

export type ReleaseViewId = "hero" | "front" | "wearable" | "rear";

export const RELEASE_VIEWS: { id: ReleaseViewId; label: string }[] = [
  { id: "hero", label: "Hero" },
  { id: "front", label: "Front" },
  { id: "wearable", label: "Wearable" },
  { id: "rear", label: "Rear" },
];

export type ReleaseShellOptions = {
  canvas: HTMLCanvasElement;
  initialExploded: boolean;
  initialPaused: boolean;
  initialView: ReleaseViewId;
  layers: ReleaseLayer[];
  onSetView: (view: ReleaseViewId) => void;
  onSetExploded: (exploded: boolean, reducedMotion: boolean) => void;
  onSetPaused: (paused: boolean) => void;
  onResetView: () => void;
  onSetOrbit: (enabled: boolean) => void;
  onEscape: () => boolean;
  onReducedMotionChange: (reducedMotion: boolean) => void;
  onSelectLayer: (id: string | null) => void;
};

export type ReleaseShell = {
  setExploded: (exploded: boolean) => void;
  setPaused: (paused: boolean) => void;
  setView: (view: ReleaseViewId) => void;
  reducedMotion: () => boolean;
  setSelectedLayer: (id: string | null) => void;
};

const button = (label: string, className: string): HTMLButtonElement => {
  const element = document.createElement("button");
  element.type = "button";
  element.className = className;
  element.textContent = label;
  return element;
};

const isTextField = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement;

export function createReleaseShell(options: ReleaseShellOptions): ReleaseShell {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  let exploded = options.initialExploded;
  let paused = options.initialPaused;
  let view = options.initialView;
  let selectedLayer: string | null = null;

  const shell = document.createElement("aside");
  shell.className = "release-shell";
  shell.setAttribute("aria-label", "Interactive watch controls");

  const heading = document.createElement("h1");
  heading.className = "release-shell__title";
  heading.setAttribute("aria-label", "17280");
  heading.innerHTML = `<span aria-hidden="true">17&#8201;280</span>
    <svg width="50" height="50" viewBox="-26 -26 52 52" aria-hidden="true" fill="none" stroke="currentColor">
      <circle r="24" stroke-width="3" stroke-dasharray="0.65 2.4916"/>
      <circle r="19.5" stroke-width="1.6"/>
      <path d="M0 -19.5 V-4 M-16.89 9.75 L-3.46 2 M16.89 9.75 L3.46 2" stroke-width="2"/>
      <circle r="4"/><circle r="1.1" fill="currentColor"/>
    </svg>`;

  const identity = document.createElement("p");
  identity.className = "release-shell__identity";
  identity.textContent = "Two hands  /  2.4 Hz  /  17,280 vph";

  const viewLabel = document.createElement("p");
  viewLabel.className = "release-shell__eyebrow";
  viewLabel.textContent = "Camera";

  const viewGroup = document.createElement("div");
  viewGroup.className = "release-shell__views";
  viewGroup.setAttribute("role", "group");
  viewGroup.setAttribute("aria-label", "Camera");
  const viewButtons = new Map<ReleaseViewId, HTMLButtonElement>();
  for (const row of RELEASE_VIEWS) {
    const viewButton = button(row.label, "release-shell__segment-button");
    viewButtons.set(row.id, viewButton);
    viewGroup.append(viewButton);
  }

  const modeLabel = document.createElement("p");
  modeLabel.className = "release-shell__eyebrow";
  modeLabel.textContent = "Assembly";

  const modeGroup = document.createElement("div");
  modeGroup.className = "release-shell__segment";
  modeGroup.setAttribute("role", "group");
  modeGroup.setAttribute("aria-label", "Assembly state");

  const assembledButton = button("Assembled", "release-shell__segment-button");
  assembledButton.setAttribute("aria-keyshortcuts", "E");
  const explodedButton = button("Exploded", "release-shell__segment-button");
  explodedButton.setAttribute("aria-keyshortcuts", "E");
  modeGroup.append(assembledButton, explodedButton);

  const actionGroup = document.createElement("div");
  actionGroup.className = "release-shell__actions";
  const pauseButton = button("Pause", "release-shell__button");
  pauseButton.setAttribute("aria-keyshortcuts", "Space");
  const resetButton = button("Reset view", "release-shell__button");
  resetButton.setAttribute("aria-keyshortcuts", "Home");
  const orbitButton = button("Orbit", "release-shell__orbit");
  orbitButton.title = "Rotate the camera during playback";
  orbitButton.setAttribute("aria-pressed", "false");
  orbitButton.addEventListener("click", () => {
    const enabled = orbitButton.getAttribute("aria-pressed") !== "true";
    orbitButton.setAttribute("aria-pressed", String(enabled));
    options.onSetOrbit(enabled);
    if (enabled && paused) choosePaused(false);
  });
  actionGroup.append(pauseButton, orbitButton, resetButton);

  const layerPanel = document.createElement("details");
  layerPanel.className = "release-shell__layers";
  layerPanel.setAttribute("aria-label", "Exploded assembly layers");
  const layerTitle = document.createElement("summary");
  layerTitle.className = "release-shell__layers-summary";
  layerTitle.textContent = "Exploded layers";
  const layerList = document.createElement("ol");
  const layerButtons = new Map<string, HTMLButtonElement>();
  const labels: Record<string, string> = { "front-sapphire": "Front sapphire", "upper-exterior": "Bezel and carrier",
    display: "Hands and dial", "upper-works": "Upper bridges and bearings", "lower-structure": "Mainplate and lower bearings",
    "holder-carrier": "Movement holder", "rear-exterior": "Caseback", "rear-sapphire": "Rear sapphire" };
  for (const layer of options.layers) {
    const item = document.createElement("li");
    item.dataset.layer = layer.id;
    const layerButton = button(labels[layer.id] ?? layer.label, "release-shell__layer-button");
    layerButton.setAttribute("aria-pressed", "false");
    layerButton.addEventListener("click", () => options.onSelectLayer(selectedLayer === layer.id ? null : layer.id));
    layerButtons.set(layer.id, layerButton);
    item.append(layerButton);
    layerList.append(item);
  }
  layerPanel.append(layerTitle, layerList);

  const instructions = document.createElement("p");
  instructions.id = "watch-instructions";
  instructions.className = "release-shell__instructions";
  instructions.innerHTML = "Drag to orbit · Scroll or pinch to zoom<br><kbd>Space</kbd> Pause &nbsp; <kbd>E</kbd> Explode &nbsp; <kbd>Home</kbd> Reset";
  options.canvas.setAttribute("aria-describedby", instructions.id);

  const descriptor = document.createElement("p");
  descriptor.className = "release-shell__descriptor";
  descriptor.textContent = "An unsigned, mechanically informed two-hand skeleton wristwatch visualization.";

  const status = document.createElement("p");
  status.className = "release-shell__status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  shell.append(
    heading,
    identity,
    viewLabel,
    viewGroup,
    modeLabel,
    modeGroup,
    layerPanel,
    actionGroup,
    instructions,
    descriptor,
    status,
  );
  document.body.append(shell);

  const focusCanvas = (): void => {
    options.canvas.focus({ preventScroll: true });
  };

  const viewLabelFor = (id: ReleaseViewId): string =>
    RELEASE_VIEWS.find((row) => row.id === id)?.label ?? "Hero";

  const sync = (announce = false): void => {
    for (const [id, viewButton] of viewButtons) {
      viewButton.setAttribute("aria-pressed", String(!exploded && view === id));
    }
    assembledButton.setAttribute("aria-pressed", String(!exploded));
    explodedButton.setAttribute("aria-pressed", String(exploded));
    layerPanel.hidden = !exploded;
    if (!exploded) layerPanel.open = false;
    pauseButton.textContent = paused ? "Resume" : "Pause";
    pauseButton.setAttribute("aria-pressed", String(paused));
    if (announce) {
      status.textContent = exploded
        ? `Exploded view. Motion ${paused ? "paused" : "playing"}.`
        : `${viewLabelFor(view)} camera. Motion ${paused ? "paused" : "playing"}.`;
    }
  };

  const chooseView = (next: ReleaseViewId): void => {
    view = next;
    exploded = false;
    options.onSetView(view);
    sync(true);
    focusCanvas();
  };

  const chooseAssembly = (next: boolean): void => {
    if (next === exploded) return;
    exploded = next;
    options.onSetExploded(exploded, media.matches);
    sync(true);
    focusCanvas();
  };

  const choosePaused = (next: boolean): void => {
    if (next === paused) return;
    paused = next;
    options.onSetPaused(paused);
    sync(true);
    focusCanvas();
  };

  const resetView = (): void => {
    view = "hero";
    exploded = false;
    options.onResetView();
    sync(true);
    focusCanvas();
  };

  for (const [id, viewButton] of viewButtons) {
    viewButton.addEventListener("click", () => chooseView(id));
  }
  assembledButton.addEventListener("click", () => chooseAssembly(false));
  explodedButton.addEventListener("click", () => chooseAssembly(true));
  pauseButton.addEventListener("click", () => choosePaused(!paused));
  resetButton.addEventListener("click", resetView);

  window.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (isTextField(event.target)) return;
    if (event.key === "e" || event.key === "E") {
      chooseAssembly(!exploded);
    } else if (event.key === "Escape") {
      if (!options.onEscape()) options.onSelectLayer(null);
    } else if (event.code === "Space" && !(event.target instanceof HTMLButtonElement) && !(event.target instanceof HTMLElement && event.target.closest("summary"))) {
      event.preventDefault();
      choosePaused(!paused);
    } else if (event.key === "Home") {
      event.preventDefault();
      resetView();
    }
  });

  const onMotionPreference = (): void => {
    if (media.matches) {
      orbitButton.setAttribute("aria-pressed", "false");
      options.onSetOrbit(false);
    }
    options.onReducedMotionChange(media.matches);
    status.textContent = media.matches
      ? "Reduced motion enabled. Motion and camera rotation paused."
      : "Reduced motion preference disabled.";
  };
  media.addEventListener("change", onMotionPreference);

  sync(false);
  return {
    setSelectedLayer: (id) => {
      selectedLayer = id;
      for (const [layerId, layerButton] of layerButtons) layerButton.setAttribute("aria-pressed", String(layerId === id));
      status.textContent = id ? `${layerButtons.get(id)?.textContent} highlighted. Select again or press Escape to clear.` : "Layer highlight cleared.";
    },
    setExploded: (next) => {
      exploded = next;
      sync(false);
    },
    setPaused: (next) => {
      paused = next;
      sync(false);
    },
    setView: (next) => {
      view = next;
      sync(false);
    },
    reducedMotion: () => media.matches,
  };
}
