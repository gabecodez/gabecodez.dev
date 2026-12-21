import { useLayoutEffect, useRef } from "react";
import sprite from "../assets/pointing-hand.png";

const frameWidth = 25;
const frameHeight = 28;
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
const reorderHandle = ".shortcut, .taskbar__app, .pet-yard__pet, .pet-yard__toy, .desktop-scrollbar";
const movableTitle = ".window[data-maximized='false'] .window__title";
const resizeHandle = ".window__resize";

function drawSymbol(context: CanvasRenderingContext2D, pose: SymbolPose, axis: ResizeAxis) {
  const pixels: { x: number; y: number }[] = [];
  for (let y = -8; y <= 8; y++) {
    for (let x = -8; x <= 8; x++) {
      const radius = Math.hypot(x, y);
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
  const motionEnabled = useRef(motion);
  const refresh = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    motionEnabled.current = motion;
    refresh.current?.();
  }, [motion]);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const desktop = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !desktop || !ctx) return;
    const cursor = canvas;
    const root = desktop;
    const context = ctx;
    const image = new Image();
    image.src = sprite;
    const compact = matchMedia("(max-width: 720px)");
    let pointer: { x: number; y: number; buttons: number } | null = null;
    let heldHandle: { id: number; pose: "grab" | "resize"; axis?: ResizeAxis } | null = null;
    let press: Press | null = null;
    let animation = 0;
    let lastPose: CursorPose | undefined;
    let lastTilt = -1;
    let lastAxis: ResizeAxis | undefined;
    let lean = 0;
    let swing = 0;
    let impulse = 0;
    let lastMove = 0;
    let ready = image.complete && image.naturalWidth > 0;

    function render(now: number) {
      animation = 0;
      if (!pointer) return;

      const target = document.elementFromPoint(pointer.x, pointer.y);
      if (!target || !root.contains(target)) {
        cursor.hidden = true;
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
      const typing = !dragging && Boolean(target.closest(textInput));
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
      } else if (typing) {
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
      const tilt = isHandPose(pose) ? 2 + Math.max(-2, Math.min(2, Math.round(lean))) : 2;
      if (pose !== lastPose || tilt !== lastTilt || axis !== lastAxis) {
        context.clearRect(0, 0, frameWidth, frameHeight);
        if (isHandPose(pose)) {
          context.imageSmoothingEnabled = false;
          context.drawImage(image, handFrames[pose] * frameWidth, tilt * frameHeight, frameWidth, frameHeight,
            0, 0, frameWidth, frameHeight);
        } else {
          drawSymbol(context, pose, axis);
        }
        cursor.dataset.pose = pose;
        cursor.dataset.tilt = String(tilt);
        lastPose = pose;
        lastTilt = tilt;
        lastAxis = axis;
      }

      const hotspot = hotspotFor(pose);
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
    image.addEventListener("load", onImageLoad);
    root.addEventListener("pointerover", track);
    root.addEventListener("pointermove", track);
    root.addEventListener("pointerdown", track);
    root.addEventListener("pointerup", track);
    root.addEventListener("pointerleave", leave);
    root.addEventListener("pointercancel", leave);
    root.addEventListener("lostpointercapture", releaseHandle);
    window.addEventListener("blur", leave);
    refresh.current = schedule;
    compact.addEventListener("change", schedule);

    return () => {
      dropState.disconnect();
      leave();
      image.removeEventListener("load", onImageLoad);
      root.removeEventListener("pointerover", track);
      root.removeEventListener("pointermove", track);
      root.removeEventListener("pointerdown", track);
      root.removeEventListener("pointerup", track);
      root.removeEventListener("pointerleave", leave);
      root.removeEventListener("pointercancel", leave);
      root.removeEventListener("lostpointercapture", releaseHandle);
      window.removeEventListener("blur", leave);
      refresh.current = null;
      compact.removeEventListener("change", schedule);
    };
  }, [pixelSize]);

  return <canvas ref={ref} className="desktop__hand pixel" width={frameWidth} height={frameHeight} aria-hidden="true" hidden />;
}
