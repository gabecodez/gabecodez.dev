import { useLayoutEffect, useRef } from "react";
import sprite from "../assets/pointing-hand.png";
import transitionSprite from "../assets/hand-transitions.png";
import typingSprite from "../assets/typing-hands.png";

const frameWidth = 25;
const frameHeight = 28;
const transitionSteps = 8;
const tiltCenter = 4;
const tiltAngle = .05;
const keyDepths = 6;
const tip = { x: 3, y: 3 };
const grip = { x: 9, y: 10 };
const center = { x: 10, y: 10 };
const handFrames = {
  rest: 0, idle: 1, ready: 2, tap: 3, grab: 4, "grab-ready": 5,
  pressing: 6, pressed: 7, rebound: 8, grasping: 9,
} as const;
type HandPose = keyof typeof handFrames;
type SymbolPose = "blocked" | "text" | "resize" | "loading";
type CursorPose = HandPose | SymbolPose;
type ResizeAxis = "horizontal" | "vertical" | "diagonal" | "reverse";
type Press = { id: number; kind: "click" | "grab"; start: number; released: number | null };
type Hotspot = { x: number; y: number };
type PoseFrame = { pose: CursorPose; frame: number; axis: ResizeAxis };
type Transition = { from: PoseFrame; start: number; duration: number };
type PointerPosition = { x: number; y: number; buttons: number };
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

function pressPose(press: Press, now: number, resting: HandPose): HandPose {
  if (press.released === null) {
    const elapsed = now - press.start;
    if (press.kind === "grab") return elapsed < 70 ? "grasping" : "grab";
    return elapsed < 55 ? "pressing" : "pressed";
  }

  const elapsed = now - press.released;
  if (press.kind === "grab") {
    if (elapsed < 35) return "grab";
    if (elapsed < 105) return "grasping";
    return resting;
  }
  if (elapsed < 48) return "pressed";
  if (elapsed < 102) return "pressing";
  if (elapsed < 170) return "rebound";
  return resting;
}

function hotspotFor(pose: CursorPose) {
  switch (pose) {
    case "grab":
    case "grab-ready":
    case "grasping": return grip;
    case "pressing": return { x: 4, y: 5 };
    case "pressed": return { x: 5, y: 7 };
    case "rebound": return { x: 3, y: 2 };
    default: return isHandPose(pose) ? tip : center;
  }
}

function isHandPose(pose: CursorPose): pose is HandPose {
  return Object.hasOwn(handFrames, pose);
}
const clickable = "a[href], button:not(:disabled), select:not(:disabled), [role='button']:not([aria-disabled='true'])";
const disabled = ":disabled, [aria-disabled='true']";
const textInput = "textarea, input:not([type='button'], [type='submit'], [type='reset'], [type='checkbox'], [type='radio']), [contenteditable]:not([contenteditable='false'])";
const editable = "textarea:not([readonly]), input:not([readonly]), [contenteditable]:not([contenteditable='false'])";
const reorderHandle = ".shortcut, .taskbar__app, .pet-yard__pet, .pet-yard__toy, .desktop-scrollbar";
const movableTitle = ".window[data-maximized='false'] .window__title";
const resizeHandle = ".window__resize";

function drawSymbol(context: CanvasRenderingContext2D, pose: SymbolPose, axis: ResizeAxis, extent = 8) {
  const pixels: { x: number; y: number }[] = [];
  for (let y = -8; y <= 8; y++) {
    for (let x = -8; x <= 8; x++) {
      const radius = Math.hypot(x, y);
      if (radius > extent + 1) continue;
      const ring = radius >= 5.2 && radius <= 7.1;
      const slash = radius < 6.7 && Math.abs(x + y) <= 1;
      const beam = (x === 0 && Math.abs(y) <= 6) || (Math.abs(y) === 6 && Math.abs(x) <= 3);
      const dx = axis === "vertical" ? y : x;
      const dy = axis === "vertical" ? x : axis === "reverse" ? -y : y;
      const arrow = axis === "horizontal" || axis === "vertical"
        ? (dy === 0 && Math.abs(dx) <= 6) || (Math.abs(dy) === 6 - Math.abs(dx) && Math.abs(dy) <= 3)
        : (dx === dy && Math.abs(dx) <= 5) ||
          (Math.abs(dx) === 5 && Math.abs(dx - dy) <= 4 && Math.sign(dx) === Math.sign(dy)) ||
          (Math.abs(dy) === 5 && Math.abs(dx - dy) <= 4 && Math.sign(dx) === Math.sign(dy));
      const pointer = x >= 0 && y >= 0 && y <= 8 && x <= Math.min(y, 4);
      if ((pose === "blocked" && (ring || slash)) || (pose === "text" && beam) ||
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
    const transitionImage = new Image();
    const typingImage = new Image();
    image.src = sprite;
    transitionImage.src = transitionSprite;
    typingImage.src = typingSprite;
    const compact = matchMedia("(max-width: 720px)");
    let pointer: PointerPosition | null = null;
    let heldHandle: { id: number; pose: "grab" | "resize"; axis?: ResizeAxis } | null = null;
    let press: Press | null = null;
    let animation = 0;
    let goal: PoseFrame | undefined;
    let transition: Transition | undefined;
    let keystroke: Typing | undefined;
    let lastTypingKey = "";
    let lean = 0;
    let swing = 0;
    let impulse = 0;
    let lastMove = 0;
    let ready = image.complete && image.naturalWidth > 0;

    function drawHand(pose: HandPose, tilt: number, y = 0) {
      context.drawImage(image, handFrames[pose] * frameWidth, Math.round(tilt) * frameHeight, frameWidth, frameHeight,
        0, y, frameWidth, frameHeight);
    }

    function drawBetweenHands(from: HandPose, to: HandPose, progress: number, tilt: number, y = 0) {
      const key = Math.round(progress * transitionSteps);
      if (from === to || key === 0 || key === transitionSteps || !transitionImage.naturalWidth) {
        const pose = progress < .5 ? from : to;
        drawHand(pose, tilt, y);
        return hotspotFor(pose);
      }

      const cell = atlasCell(handFrames[from], handFrames[to], key);
      const columns = transitionImage.naturalWidth / frameWidth;
      const hotspot = interpolateHotspot(hotspotFor(from), hotspotFor(to), key / transitionSteps);
      // Keep the current sway during the articulated frames. This transform
      // happens on the logical canvas, before the pixel-art upscaling.
      context.save();
      context.translate(hotspot.x, hotspot.y + y);
      context.rotate((tilt - tiltCenter) * tiltAngle);
      context.drawImage(transitionImage, cell % columns * frameWidth, Math.floor(cell / columns) * frameHeight,
        frameWidth, frameHeight, -hotspot.x, -hotspot.y, frameWidth, frameHeight);
      context.restore();
      return hotspot;
    }

    function drawPose({ pose, axis, frame }: PoseFrame) {
      if (isHandPose(pose)) drawHand(pose, frame);
      else drawSymbol(context, pose, axis);
      return hotspotFor(pose);
    }

    function drawEntry(state: PoseFrame, progress: number) {
      if (isHandPose(state.pose)) {
        return drawBetweenHands("grab", state.pose, progress, state.frame, Math.round(4 * (1 - progress)));
      }
      drawSymbol(context, state.pose, state.axis, Math.round(8 * progress));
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
        const split = 12;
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
      if (!pointer || !target || !root.contains(target)) {
        cursor.hidden = true;
        goal = undefined;
        transition = undefined;
        if (keystroke) schedule();
        return;
      }

      const holding = Boolean(pointer.buttons & 1);
      const reordering = holding && root.dataset.reordering === "true";
      const dragging = holding && (heldHandle?.pose === "grab" || reordering ||
        Boolean(root.querySelector(".desktop__selection")));
      const blocked = reordering ? root.dataset.dropBlocked === "true" : !dragging && Boolean(target.closest(disabled));
      const resizing = heldHandle?.pose === "resize" || (!dragging && Boolean(target.closest(resizeHandle)));
      const axis = heldHandle?.axis ??
        (target.closest<HTMLElement>(resizeHandle)?.dataset.resizeAxis as ResizeAxis | undefined) ?? "diagonal";
      const overText = !dragging && Boolean(target.closest(textInput));
      const interactive = Boolean(target.closest(clickable));
      const canGrab = Boolean(target.closest(reorderHandle)) ||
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
      } else if (motionEnabled.current) {
        const cycle = interactive ? 920 : 2500;
        if (now % cycle > cycle * 0.74 && now % cycle < cycle * 0.91) pose = interactive ? "tap" : "idle";
      }
      if (press && motionEnabled.current && isHandPose(pose)) {
        if (press.released !== null && now - press.released >= 170) {
          press = null;
        } else {
          if (dragging) press.kind = "grab";
          pose = pressPose(press, now, pose);
        }
      }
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
      const poseChanged = pose !== goal?.pose || (pose === "resize" && axis !== goal.axis);
      if (poseChanged && goal && motion) {
        const duration = press ? 72 : 164;
        let from = goal;
        let start = now - 12;
        if (transition) {
          const elapsed = Math.min(1, (now - transition.start) / transition.duration);
          if (pose === transition.from.pose && (pose !== "resize" || axis === transition.from.axis)) {
            start = now - (1 - elapsed) * duration;
          } else if (elapsed < .5) {
            from = transition.from;
          }
        }
        transition = { from, start, duration };
      }
      const wasTransitioning = Boolean(transition);
      if (!motion) transition = undefined;
      const frameChanged = poseChanged || tilt !== goal?.frame;
      if (frameChanged || !goal) {
        cursor.dataset.pose = pose;
        cursor.dataset.tilt = String(tilt);
        goal = { pose, frame: tilt, axis };
      }

      let hotspot = hotspotFor(pose);
      if (transition || wasTransitioning || frameChanged) context.clearRect(0, 0, frameWidth, frameHeight);
      if (transition) {
        const progress = Math.min(1, (now - transition.start) / transition.duration);
        if (progress >= 1) {
          transition = undefined;
          hotspot = drawPose(goal);
        } else {
          hotspot = drawTransition(transition.from, goal, progress);
        }
      } else if (frameChanged || wasTransitioning) {
        hotspot = drawPose(goal);
      }
      const x = (Math.round(pointer.x / pixelSize) - hotspot.x) * pixelSize;
      const y = (Math.round(pointer.y / pixelSize) - hotspot.y) * pixelSize;
      cursor.style.left = `${x}px`;
      cursor.style.top = `${y}px`;
      cursor.hidden = false;
      if (motionEnabled.current) schedule();
    }

    function schedule() {
      if (!animation) animation = requestAnimationFrame(render);
    }

    function leave() {
      pointer = null;
      heldHandle = null;
      press = null;
      lean = 0;
      swing = 0;
      impulse = 0;
      cancelAnimationFrame(animation);
      animation = 0;
      cursor.hidden = true;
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
      if (event.type === "pointerdown" && event.isPrimary && event.button === 0 && event.target instanceof Element) {
        const target = event.target;
        const edge = target.closest<HTMLElement>(resizeHandle);
        if (edge) {
          heldHandle = { id: event.pointerId, pose: "resize", axis: edge.dataset.resizeAxis as ResizeAxis };
        } else if (target.closest(reorderHandle) || (!compact.matches && target.closest(movableTitle))) {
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
      if (pointer && event.type === "pointermove") {
        const dx = event.clientX - pointer.x;
        const dy = event.clientY - pointer.y;
        const elapsed = Math.max(8, event.timeStamp - lastMove);
        impulse = Math.max(-2.4, Math.min(2.4, (dx + dy * 0.26) * 2.2 / elapsed));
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
