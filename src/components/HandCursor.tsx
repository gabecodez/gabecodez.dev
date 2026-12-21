import { useLayoutEffect, useRef } from "react";
import sprite from "../assets/pointing-hand.png";
import clickSprite from "../assets/hand-click.png";
import waveSprite from "../assets/hand-idle-wave.png";
import transitionSprite from "../assets/hand-transitions.png";
import typingSprite from "../assets/typing-hands.png";
import { desktopDragThreshold } from "./useDesktopSelection";

const frameWidth = 28;
const frameHeight = 31;
const transitionSteps = 8;
const tiltCenter = 4;
const transitionTilts = 5;
const keyDepths = 6;
const tip = { x: 9, y: 2 };
const grip = { x: 13, y: 11 };
const center = { x: 11, y: 11 };
const handFrames = {
  rest: 0, ready: 1, tap: 2, grab: 3, "grab-ready": 4, grasping: 5,
} as const;
// The animated fingertip lifts above the hit point, then lands back on it.
const clickHotspots = ([
  [9, 2], [9, 4], [9, 6], [9, 6], [9, 5], [9, 5], [9, 4],
  [9, 4], [9, 4], [9, 4], [9, 5], [9, 5], [9, 5],
] as const).map(([x, y]) => ({ x, y }));
const clickTravel = 138;
const clickHold = 34;
const clickReturn = 152;
const waveSteps = 28;
const waveDuration = 1080;
const waveDelay = 1600;
const waveInterval = 4300;
type HandPose = keyof typeof handFrames;
type SymbolPose = "blocked" | "text" | "resize" | "loading";
type CursorPose = HandPose | SymbolPose;
type ResizeAxis = "horizontal" | "vertical" | "diagonal" | "reverse";
type Press = { id: number; kind: "click" | "grab"; start: number; released: number | null };
type Hotspot = { x: number; y: number };
type PoseFrame = { pose: CursorPose; frame: number; axis: ResizeAxis };
type Transition = { from?: PoseFrame; start: number; duration: number };
type PointerPosition = { x: number; y: number; buttons: number };
type HeldHandle =
  | { id: number; pose: "grab" }
  | { id: number; pose: "resize"; axis: ResizeAxis }
  | { id: number; pose: "scroll"; x: number; y: number; moved: boolean };
type KeyTap = { start: number; from: number };
type Typing = { field: HTMLElement; start: number; time: number; strike: number; left?: KeyTap; right?: KeyTap };
const typingLinger = 520;

function interpolateHotspot(from: Hotspot, to: Hotspot, fraction: number): Hotspot {
  return {
    x: Math.round(from.x + (to.x - from.x) * fraction),
    y: Math.round(from.y + (to.y - from.y) * fraction),
  };
}

function atlasCell(from: number, to: number, key: number) {
  const first = Math.min(from, to);
  const last = Math.max(from, to);
  // The sheet stores the upper triangle of the pose pairs in row order.
  const precedingPairs = first * (2 * Object.keys(handFrames).length - first - 1) / 2;
  const inBetween = transitionSteps - 1;
  return (precedingPairs + last - first - 1) * inBetween + (from < to ? key - 1 : inBetween - key);
}

function tapDepth(tap: KeyTap | undefined, now: number) {
  if (!tap) return 0;
  const elapsed = Math.max(0, now - tap.start);
  const attack = Math.min(1, elapsed / 48);
  const release = Math.max(0, Math.min(1, (174 - elapsed) / 126));
  const amount = (tap.from + (1 - tap.from) * attack * (2 - attack)) * release * release * (3 - 2 * release);
  return amount;
}

function typingFrame(typing: Typing, now: number) {
  const left = Math.round(tapDepth(typing.left, now) * keyDepths);
  const right = Math.round(tapDepth(typing.right, now) * keyDepths);
  return left + right * (keyDepths + 1);
}

function grabPose(press: Press, now: number, resting: HandPose): HandPose {
  if (press.released === null) return now - press.start < 70 ? "grasping" : "grab";

  const elapsed = now - press.released;
  if (elapsed < 35) return "grab";
  if (elapsed < 105) return "grasping";
  return resting;
}

function clickFrame(press: Press, now: number) {
  const last = clickHotspots.length - 1;
  const elapsed = Math.max(0, now - press.start);
  const cycle = clickTravel + clickHold + clickReturn;
  if (press.released !== null) {
    const cyclesToPlay = Math.max(1, Math.ceil((press.released - press.start) / cycle));
    if (elapsed >= cyclesToPlay * cycle) return null;
  }
  const phase = elapsed % cycle;
  if (phase < clickTravel) return Math.floor(phase / clickTravel * last);
  const retreat = Math.max(0, phase - clickTravel - clickHold);
  return last - Math.floor(retreat / clickReturn * last);
}

function hotspotFor(pose: CursorPose) {
  switch (pose) {
    case "grab":
    case "grab-ready":
    case "grasping": return grip;
    default: return isHandPose(pose) ? tip : center;
  }
}

function isHandPose(pose: CursorPose): pose is HandPose {
  return Object.hasOwn(handFrames, pose);
}
const scrollHandle = ".desktop-scrollbar";
const clickable = "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), label, summary, " +
  "[role='button']:not([aria-disabled='true']), " + scrollHandle;
const disabled = ":disabled, [aria-disabled='true']";
const textInput = "textarea, input:not([type='button'], [type='submit'], [type='reset'], [type='checkbox'], [type='radio']), [contenteditable]:not([contenteditable='false'])";
const editable = "textarea:not([readonly]), input:not([readonly]), [contenteditable]:not([contenteditable='false'])";
const grabHandle = ".shortcut, .pet-yard__pet, .pet-yard__toy";
const movableTitle = ".window[data-maximized='false'] .window__title";
const resizeHandle = ".window__resize";

function drawSymbol(context: CanvasRenderingContext2D, pose: SymbolPose, axis: ResizeAxis, progress = 1, stretch = 0) {
  const pixels: { x: number; y: number }[] = [];
  const diagonal = axis === "diagonal" || axis === "reverse";
  const length = Math.max(1, Math.round((diagonal ? 5 : 6) * progress) + stretch);
  const head = Math.min(3, length - 1);
  const beamHeight = Math.round(6 * progress);
  const beamWidth = Math.max(0, Math.round(9 * progress - 6));
  const slash = Math.max(0, Math.min(1, (progress - .55) / .45));
  for (let y = -9; y <= 9; y++) {
    for (let x = -9; x <= 9; x++) {
      const radius = Math.hypot(x, y);
      const angle = (Math.atan2(x, -y) + Math.PI * 2) % (Math.PI * 2);
      const ring = radius >= 5.2 && radius <= 7.1 && angle <= Math.PI * 2 * progress;
      const stroke = slash > 0 && radius < 6.7 && Math.abs(x + y) <= 1 && x <= -5 + 10 * slash;
      const beam = (x === 0 && Math.abs(y) <= beamHeight) ||
        (Math.abs(y) === beamHeight && Math.abs(x) <= beamWidth);
      const dx = axis === "vertical" ? y : x;
      const dy = axis === "vertical" ? x : axis === "reverse" ? -y : y;
      const arrow = diagonal
        ? (dx === dy && Math.abs(dx) <= length) ||
          (Math.max(Math.abs(dx), Math.abs(dy)) === length && Math.abs(dx - dy) <= head && Math.sign(dx) === Math.sign(dy))
        : (dy === 0 && Math.abs(dx) <= length) || (Math.abs(dy) === length - Math.abs(dx) && Math.abs(dy) <= head);
      const pointer = x >= 0 && y >= 0 && y <= Math.round(8 * progress) && x <= Math.min(y, 4);
      if ((pose === "blocked" && (ring || stroke)) || (pose === "text" && beam) ||
          (pose === "resize" && arrow) || (pose === "loading" && pointer)) {
        pixels.push({ x: x + center.x, y: y + center.y });
      }
    }
  }

  context.fillStyle = "#281c45";
  for (const { x, y } of pixels) context.fillRect(x - 1, y - 1, 3, 3);
  context.fillStyle = pose === "blocked" ? "#ff899e" : "#e6eeff";
  for (const { x, y } of pixels) context.fillRect(x, y, 1, 1);
}

export function HandCursor({ pixelSize, motion }: { pixelSize: number; motion: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const typingRef = useRef<HTMLCanvasElement>(null);
  const motionEnabled = useRef(motion);
  const refresh = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    motionEnabled.current = motion;
    refresh.current?.();
  }, [motion]);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const typing = typingRef.current;
    const desktop = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    const typingCtx = typing?.getContext("2d");
    if (!canvas || !typing || !desktop || !ctx || !typingCtx) return;
    const cursor = canvas;
    const typingCanvas = typing;
    const root = desktop;
    const context = ctx;
    context.imageSmoothingEnabled = false;
    const typingContext = typingCtx;
    const image = new Image();
    const clickImage = new Image();
    const waveImage = new Image();
    const transitionImage = new Image();
    const typingImage = new Image();
    image.src = sprite;
    clickImage.src = clickSprite;
    waveImage.src = waveSprite;
    transitionImage.src = transitionSprite;
    typingImage.src = typingSprite;
    const compact = matchMedia("(max-width: 720px)");
    let pointer: PointerPosition | null = null;
    let heldHandle: HeldHandle | null = null;
    let press: Press | null = null;
    let animation = 0;
    let goal: PoseFrame | undefined;
    let transition: Transition | undefined;
    let keystroke: Typing | undefined;
    let lastTypingKey = "";
    let lastClickFrame = -1;
    let lastWaveFrame = -1;
    let resizePressedAt = -Infinity;
    let lean = 0;
    let swing = 0;
    let impulse = 0;
    let lastMove = 0;
    let lastActivity = 0;
    let clickableTarget: Element | null = null;
    let clickableSince = 0;
    let ready = image.complete && image.naturalWidth > 0;

    function drawHand(pose: HandPose, tilt: number, y = 0) {
      context.drawImage(image, handFrames[pose] * frameWidth, Math.round(tilt) * frameHeight, frameWidth, frameHeight,
        0, y, frameWidth, frameHeight);
    }

    function positionCursor(point: PointerPosition, hotspot: Hotspot) {
      cursor.style.left = `${(Math.round(point.x / pixelSize) - hotspot.x) * pixelSize}px`;
      cursor.style.top = `${(Math.round(point.y / pixelSize) - hotspot.y) * pixelSize}px`;
      cursor.hidden = false;
    }

    function drawGesture(image: HTMLImageElement, frame: number) {
      const columns = image.naturalWidth / frameWidth;
      const x = frame % columns * frameWidth;
      const y = Math.floor(frame / columns) * frameHeight;
      context.clearRect(0, 0, frameWidth, frameHeight);
      context.drawImage(image, x, y, frameWidth, frameHeight, 0, 0, frameWidth, frameHeight);
    }

    function drawClick(point: PointerPosition, frame: number) {
      if (frame !== lastClickFrame) {
        drawGesture(clickImage, frame);
        cursor.dataset.pose = frame < 4 ? "click-lift" : "click-press";
        lastClickFrame = frame;
      }
      positionCursor(point, clickHotspots[frame]!);
    }

    function drawBetweenHands(from: HandPose, to: HandPose, progress: number, tilt: number, y = 0) {
      const key = Math.round(progress * transitionSteps);
      if (from === to || key === 0 || key === transitionSteps || !transitionImage.naturalWidth) {
        const pose = progress < .5 ? from : to;
        drawHand(pose, tilt, y);
        return hotspotFor(pose);
      }

      const bank = Math.round(tilt * (transitionTilts - 1) / (tiltCenter * 2));
      const cell = atlasCell(handFrames[from], handFrames[to], key) * transitionTilts + bank;
      const columns = transitionImage.naturalWidth / frameWidth;
      const hotspot = interpolateHotspot(hotspotFor(from), hotspotFor(to), key / transitionSteps);
      context.drawImage(transitionImage, cell % columns * frameWidth, Math.floor(cell / columns) * frameHeight,
        frameWidth, frameHeight, 0, y, frameWidth, frameHeight);
      return hotspot;
    }

    function drawPose({ pose, axis, frame }: PoseFrame) {
      if (isHandPose(pose)) drawHand(pose, frame);
      else drawSymbol(context, pose, axis, 1, pose === "resize" ? frame : 0);
      return hotspotFor(pose);
    }

    function drawEntry(state: PoseFrame, progress: number) {
      if (isHandPose(state.pose)) {
        return drawBetweenHands("tap", state.pose, progress, state.frame, Math.round(4 * (1 - progress)));
      }
      drawSymbol(context, state.pose, state.axis, progress, state.pose === "resize" ? state.frame : 0);
      return hotspotFor(state.pose);
    }

    function drawTransition(from: PoseFrame, to: PoseFrame, progress: number) {
      if (isHandPose(from.pose) && isHandPose(to.pose)) {
        const eased = progress * progress * (3 - 2 * progress);
        return drawBetweenHands(from.pose, to.pose, eased, from.frame + (to.frame - from.frame) * progress);
      }
      if (progress < .5) return drawEntry(from, 1 - progress * 2);
      return drawEntry(to, progress * 2 - 1);
    }

    function drawTypingHands(field: HTMLElement, at: PointerPosition | null, frame: number, entrance: number) {
      const bounds = field.getBoundingClientRect();
      if (!bounds.width || !bounds.height) {
        typingCanvas.hidden = true;
        return;
      }
      const width = frameWidth * pixelSize;
      const height = frameHeight * pixelSize;
      const viewport = window.visualViewport;
      const left = viewport?.offsetLeft ?? 0;
      const top = viewport?.offsetTop ?? 0;
      const right = left + (viewport?.width ?? window.innerWidth);
      const bottom = top + (viewport?.height ?? window.innerHeight);
      let x: number;
      let y: number;
      if (at) {
        x = at.x - width / 2;
        // The fingers start below the sprite's top edge. Tuck the hands
        // near the pointer and flip the pair above it at the bottom edge.
        const below = at.y - 5 * pixelSize;
        y = below + height <= bottom ? below : at.y - height - 2 * pixelSize;
      } else {
        const fitRight = bounds.right + width <= right;
        const fitBelow = bounds.bottom + height <= bottom;
        x = fitRight ? bounds.right : bounds.right - width;
        y = fitRight ? bounds.top : fitBelow ? bounds.bottom : bounds.top - height;
      }
      const snap = (position: number, min: number, max: number) =>
        Math.max(Math.ceil(min / pixelSize), Math.min(Math.round(position / pixelSize), Math.floor(max / pixelSize))) * pixelSize;
      typingCanvas.style.left = `${snap(x, left, right - width)}px`;
      typingCanvas.style.top = `${snap(y, top, bottom - height)}px`;

      // Assemble the pair on the logical pixel grid as the wrists settle.
      const spread = Math.round((1 - entrance) * 5);
      const drop = Math.round((1 - entrance) * 3);
      const key = `${frame}:${spread}:${drop}`;
      if (key !== lastTypingKey) {
        const columns = keyDepths + 1;
        const sourceX = frame % columns * frameWidth;
        const sourceY = Math.floor(frame / columns) * frameHeight;
        const split = frameWidth / 2;
        typingContext.clearRect(0, 0, frameWidth, frameHeight);
        typingContext.drawImage(typingImage, sourceX, sourceY, split, frameHeight, -spread, drop, split, frameHeight);
        typingContext.drawImage(typingImage, sourceX + split, sourceY, frameWidth - split, frameHeight,
          split + spread, drop, frameWidth - split, frameHeight);
        lastTypingKey = key;
      }
      typingCanvas.hidden = false;
    }

    function render(now: number) {
      animation = 0;
      const motion = motionEnabled.current;
      if (keystroke && (!motion || now - keystroke.time >= typingLinger || !keystroke.field.contains(document.activeElement))) {
        keystroke = undefined;
      }
      const target = pointer ? document.elementFromPoint(pointer.x, pointer.y) : null;
      if (keystroke && typingImage.naturalWidth) {
        const elapsed = now - keystroke.time;
        const entrance = Math.max(0, Math.min(1, (now - keystroke.start) / 85, (typingLinger - elapsed) / 85));
        drawTypingHands(keystroke.field, target && root.contains(target) ? pointer : null,
          typingFrame(keystroke, now), entrance);
      } else {
        typingCanvas.hidden = true;
      }
      if (!typingCanvas.hidden || !pointer || !target || !root.contains(target)) {
        cursor.hidden = true;
        goal = undefined;
        transition = undefined;
        lastClickFrame = -1;
        lastWaveFrame = -1;
        if (keystroke) schedule();
        return;
      }

      const holding = Boolean(pointer.buttons & 1);
      const reordering = holding && root.dataset.reordering === "true";
      const scrolling = heldHandle?.pose === "scroll" && heldHandle.moved;
      const dragging = holding && (heldHandle?.pose === "grab" || scrolling || reordering ||
        Boolean(root.querySelector(".desktop__selection")));
      const blocked = reordering ? root.dataset.dropBlocked === "true" : !dragging && Boolean(target.closest(disabled));
      const resizing = heldHandle?.pose === "resize" || (!dragging && Boolean(target.closest(resizeHandle)));
      const axis = (heldHandle?.pose === "resize" ? heldHandle.axis : undefined) ??
        (target.closest<HTMLElement>(resizeHandle)?.dataset.resizeAxis as ResizeAxis | undefined) ?? "diagonal";
      const overText = !dragging && Boolean(target.closest(textInput));
      const action = target.closest(clickable);
      if (action !== clickableTarget) {
        clickableTarget = action;
        clickableSince = now;
      }
      const interactive = Boolean(action);
      const hoverAge = now - clickableSince;
      const canGrab = Boolean(target.closest(grabHandle)) ||
        (!compact.matches && Boolean(target.closest(movableTitle)));

      let pose: CursorPose = interactive ? "ready" : "rest";
      if (blocked) {
        pose = "blocked";
      } else if (resizing) {
        pose = "resize";
      } else if (dragging) {
        pose = "grab";
      } else if (overText) {
        pose = "text";
      } else if (canGrab) {
        pose = "grab-ready";
      } else if (holding) {
        pose = "tap";
      } else if (motion && !press && interactive &&
          ((hoverAge >= 70 && hoverAge < 190) || (hoverAge >= 290 && hoverAge < 410))) {
        pose = "tap";
      }
      const idle = now - lastActivity - waveDelay;
      const wavePhase = idle % waveInterval;
      if (motion && !press && !holding && pose === "rest" && waveImage.naturalWidth &&
          idle >= 0 && wavePhase < waveDuration) {
        const frame = Math.round(wavePhase / waveDuration * waveSteps);
        if (frame !== lastWaveFrame) {
          drawGesture(waveImage, frame);
          cursor.dataset.pose = "idle";
          lastWaveFrame = frame;
        }
        goal = undefined;
        transition = undefined;
        positionCursor(pointer, tip);
        schedule();
        return;
      }
      lastWaveFrame = -1;
      if (press && motion) {
        if (dragging) press.kind = "grab";
        if (press.kind === "grab") {
          if (press.released !== null && now - press.released >= 105) press = null;
          else if (isHandPose(pose)) pose = grabPose(press, now, pose);
        } else {
          const frame = clickFrame(press, now);
          if (frame === null || !isHandPose(pose)) press = null;
          else if (clickImage.naturalWidth) {
            goal = undefined;
            transition = undefined;
            drawClick(pointer, frame);
            schedule();
            return;
          }
        }
      }
      lastClickFrame = -1;
      if (isHandPose(pose) && !ready) pose = "loading";

      if (motionEnabled.current) {
        const targetLean = now - lastMove < 52 ? impulse : 0;
        swing = (swing + (targetLean - lean) * 0.23) * 0.65;
        lean += swing;
      } else {
        lean = 0;
        swing = 0;
      }
      const tilt = isHandPose(pose) ? tiltCenter + Math.max(-tiltCenter, Math.min(tiltCenter, Math.round(lean * 2))) : tiltCenter;
      const resizePhase = Math.max(0, Math.min(1, (now - resizePressedAt) / 170));
      const stretch = motion ? Math.round(2 * Math.sin(Math.PI * resizePhase)) : 0;
      const frame = pose === "resize" ? stretch : tilt;
      const poseChanged = pose !== goal?.pose || (pose === "resize" && axis !== goal.axis);
      if (poseChanged && goal && motion) {
        const duration = press ? 72 : pose === "tap" || goal.pose === "tap" ? 104 : 164;
        let from = goal;
        let start = now - 12;
        if (transition?.from) {
          const elapsed = Math.min(1, (now - transition.start) / transition.duration);
          if (pose === transition.from.pose && (pose !== "resize" || axis === transition.from.axis)) {
            start = now - (1 - elapsed) * duration;
          } else if (elapsed < .5) {
            from = transition.from;
          }
        }
        transition = { from, start, duration };
      } else if (poseChanged && motion && !isHandPose(pose) && pose !== "loading") {
        transition = { start: now, duration: 105 };
      }
      const wasTransitioning = Boolean(transition);
      if (!motion) transition = undefined;
      const frameChanged = poseChanged || frame !== goal?.frame;
      if (frameChanged || !goal) {
        cursor.dataset.pose = pose;
        cursor.dataset.tilt = String(tilt);
        goal = { pose, frame, axis };
      }

      let hotspot = hotspotFor(pose);
      if (transition || wasTransitioning || frameChanged) context.clearRect(0, 0, frameWidth, frameHeight);
      if (transition) {
        const progress = Math.min(1, (now - transition.start) / transition.duration);
        if (progress >= 1) {
          transition = undefined;
          hotspot = drawPose(goal);
        } else {
          hotspot = transition.from ? drawTransition(transition.from, goal, progress) : drawEntry(goal, progress);
        }
      } else if (frameChanged || wasTransitioning) {
        hotspot = drawPose(goal);
      }
      positionCursor(pointer, hotspot);
      if (motionEnabled.current) schedule();
    }

    function schedule() {
      if (!animation) animation = requestAnimationFrame(render);
    }

    function leave() {
      pointer = null;
      heldHandle = null;
      press = null;
      clickableTarget = null;
      resizePressedAt = -Infinity;
      lean = 0;
      swing = 0;
      impulse = 0;
      cancelAnimationFrame(animation);
      animation = 0;
      cursor.hidden = true;
      lastClickFrame = -1;
      lastWaveFrame = -1;
      goal = undefined;
      transition = undefined;
      if (keystroke) schedule();
    }

    function stopTyping() {
      keystroke = undefined;
      typingCanvas.hidden = true;
    }

    function blur() {
      stopTyping();
      leave();
    }

    function type(event: Event) {
      if (!motionEnabled.current || !(event.target instanceof HTMLElement)) return;
      const field = event.target.closest<HTMLElement>(editable);
      if (!field || !field.contains(document.activeElement) || field.closest(disabled)) return;
      if (field instanceof HTMLInputElement && !["text", "search", "email", "password", "tel", "url", "number"].includes(field.type)) return;
      const time = performance.now();
      const previous = keystroke?.field === field && time - keystroke.time < typingLinger ? keystroke : undefined;
      const strike = (previous?.strike ?? 0) + 1;
      const side = strike % 2 ? "left" : "right";
      keystroke = {
        ...previous, field, start: previous?.start ?? time, time, strike,
        [side]: { start: time, from: tapDepth(previous?.[side], time) },
      };
      schedule();
    }

    function track(event: PointerEvent) {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") {
        leave();
        return;
      }
      // Firefox can report a stale button mask on a retargeted pointerover after release.
      const buttons = event.type === "pointerover" ? pointer?.buttons ?? event.buttons : event.buttons;
      if (!pointer || pointer.x !== event.clientX || pointer.y !== event.clientY || pointer.buttons !== buttons) {
        lastActivity = event.timeStamp;
      }
      if (event.type === "pointerdown" && event.isPrimary && event.button === 0 && event.target instanceof Element) {
        const target = event.target;
        const edge = target.closest<HTMLElement>(resizeHandle);
        if (edge) {
          heldHandle = { id: event.pointerId, pose: "resize", axis: edge.dataset.resizeAxis as ResizeAxis };
          resizePressedAt = event.timeStamp;
        } else if (target.closest(scrollHandle)) {
          heldHandle = { id: event.pointerId, pose: "scroll", x: event.clientX, y: event.clientY, moved: false };
        } else if (target.closest(grabHandle) || (!compact.matches && target.closest(movableTitle))) {
          heldHandle = { id: event.pointerId, pose: "grab" };
        }
        press = motionEnabled.current && !target.closest(resizeHandle + ", " + textInput + ", " + disabled)
          ? { id: event.pointerId, kind: heldHandle?.pose === "grab" ? "grab" : "click", start: event.timeStamp, released: null }
          : null;
      }
      if ((buttons & 1) === 0) {
        if (heldHandle?.id === event.pointerId) heldHandle = null;
        if (press?.id === event.pointerId && press.released === null) press.released = event.timeStamp;
      }
      if (event.type === "pointermove" && heldHandle?.pose === "scroll" &&
          heldHandle.id === event.pointerId && Math.hypot(event.clientX - heldHandle.x, event.clientY - heldHandle.y) >= desktopDragThreshold) {
        heldHandle.moved = true;
      }
      if (pointer && event.type === "pointermove") {
        const dx = event.clientX - pointer.x;
        const dy = event.clientY - pointer.y;
        const elapsed = Math.max(8, event.timeStamp - lastMove);
        impulse = Math.max(-2.4, Math.min(2.4, (dx + dy * 0.3) * 3.25 / elapsed));
        lastMove = event.timeStamp;
      }
      pointer = { x: event.clientX, y: event.clientY, buttons };
      schedule();
    }

    function releaseHandle(event: PointerEvent) {
      if (heldHandle?.id !== event.pointerId) return;
      heldHandle = null;
      schedule();
    }

    function onImageLoad() {
      ready = true;
      schedule();
    }

    const dropState = new MutationObserver(schedule);
    dropState.observe(root, { attributes: true, attributeFilter: ["data-reordering", "data-drop-blocked"] });

    cursor.style.width = `${frameWidth * pixelSize}px`;
    cursor.style.height = `${frameHeight * pixelSize}px`;
    typingCanvas.style.width = cursor.style.width;
    typingCanvas.style.height = cursor.style.height;
    image.addEventListener("load", onImageLoad);
    clickImage.addEventListener("load", schedule);
    waveImage.addEventListener("load", schedule);
    transitionImage.addEventListener("load", schedule);
    typingImage.addEventListener("load", schedule);
    root.addEventListener("pointerover", track);
    root.addEventListener("pointermove", track);
    root.addEventListener("pointerdown", track);
    root.addEventListener("pointerup", track);
    root.addEventListener("pointerleave", leave);
    root.addEventListener("pointercancel", leave);
    root.addEventListener("lostpointercapture", releaseHandle);
    root.addEventListener("input", type);
    root.addEventListener("focusout", stopTyping);
    window.addEventListener("blur", blur);
    refresh.current = schedule;
    compact.addEventListener("change", schedule);

    return () => {
      dropState.disconnect();
      blur();
      image.removeEventListener("load", onImageLoad);
      clickImage.removeEventListener("load", schedule);
      waveImage.removeEventListener("load", schedule);
      transitionImage.removeEventListener("load", schedule);
      typingImage.removeEventListener("load", schedule);
      root.removeEventListener("pointerover", track);
      root.removeEventListener("pointermove", track);
      root.removeEventListener("pointerdown", track);
      root.removeEventListener("pointerup", track);
      root.removeEventListener("pointerleave", leave);
      root.removeEventListener("pointercancel", leave);
      root.removeEventListener("lostpointercapture", releaseHandle);
      root.removeEventListener("input", type);
      root.removeEventListener("focusout", stopTyping);
      window.removeEventListener("blur", blur);
      refresh.current = null;
      compact.removeEventListener("change", schedule);
    };
  }, [pixelSize]);

  return (
    <>
      <canvas ref={ref} className="desktop__hand pixel" width={frameWidth} height={frameHeight} aria-hidden="true" hidden />
      <canvas ref={typingRef} className="desktop__typing-hands pixel" width={frameWidth} height={frameHeight} aria-hidden="true" hidden />
    </>
  );
}
