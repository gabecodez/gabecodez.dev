import { useLayoutEffect, useRef } from "react";
import sprite from "../assets/pointing-hand.png";
import typingSprite from "../assets/typing-hands.png";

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
type CursorPose = HandPose | SymbolPose | "typing";
type ResizeAxis = "horizontal" | "vertical" | "diagonal" | "reverse";
type Press = { id: number; kind: "click" | "grab"; start: number; released: number | null };
type Hotspot = { x: number; y: number };
type Transition = { pixels: Uint32Array; hotspot: Hotspot; start: number };

const dissolvePattern = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function copyFrame(source: Uint32Array, x: number, y: number, offsetX: number, offsetY: number) {
  x += offsetX;
  y += offsetY;
  return x >= 0 && x < frameWidth && y >= 0 && y < frameHeight ? source[y * frameWidth + x]! : 0;
}

function dissolveFrame(output: Uint32Array, from: Transition, to: Uint32Array, hotspot: Hotspot, end: Hotspot, progress: number) {
  for (let y = 0; y < frameHeight; y++) {
    for (let x = 0; x < frameWidth; x++) {
      const rank = dissolvePattern[((y - hotspot.y) & 3) * 4 + ((x - hotspot.x) & 3)]!;
      // Align both silhouettes at the pointer and switch whole logical pixels.
      output[y * frameWidth + x] = rank < progress * 16
        ? copyFrame(to, x, y, end.x - hotspot.x, end.y - hotspot.y)
        : copyFrame(from.pixels, x, y, from.hotspot.x - hotspot.x, from.hotspot.y - hotspot.y);
    }
  }
}

function typingFrame(strike: number, elapsed: number) {
  if (elapsed >= 165) return 0;
  return (strike % 2 ? 1 : 3) + (elapsed >= 75 ? 1 : 0);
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
    const buffer = document.createElement("canvas");
    buffer.width = frameWidth;
    buffer.height = frameHeight;
    const bufferContext = buffer.getContext("2d", { willReadFrequently: true });
    if (!canvas || !typing || !desktop || !ctx || !typingCtx || !bufferContext) return;
    const cursor = canvas;
    const typingCanvas = typing;
    const root = desktop;
    const context = ctx;
    const typingContext = typingCtx;
    const frameContext = bufferContext;
    const output = context.createImageData(frameWidth, frameHeight);
    const outputPixels = new Uint32Array(output.data.buffer);
    let goalPixels = outputPixels;
    const image = new Image();
    const typingImage = new Image();
    image.src = sprite;
    typingImage.src = typingSprite;
    const compact = matchMedia("(max-width: 720px)");
    let pointer: { x: number; y: number; buttons: number } | null = null;
    let heldHandle: { id: number; pose: "grab" | "resize"; axis?: ResizeAxis } | null = null;
    let press: Press | null = null;
    let animation = 0;
    let lastPose: CursorPose | undefined;
    let lastFrame = -1;
    let lastAxis: ResizeAxis | undefined;
    let lastHotspot = tip;
    let transition: Transition | undefined;
    let keystroke: { field: HTMLElement; time: number; strike: number } | undefined;
    let lastTypingFrame = -1;
    let lean = 0;
    let swing = 0;
    let impulse = 0;
    let lastMove = 0;
    let ready = image.complete && image.naturalWidth > 0;

    function drawTyping(ctx: CanvasRenderingContext2D, frame: number) {
      ctx.clearRect(0, 0, frameWidth, frameHeight);
      ctx.drawImage(typingImage, frame * frameWidth, 0, frameWidth, frameHeight, 0, 0, frameWidth, frameHeight);
    }

    function drawTypingBesideField(field: HTMLElement, frame: number) {
      const bounds = field.getBoundingClientRect();
      if (!bounds.width || !bounds.height) {
        typingCanvas.hidden = true;
        return;
      }
      const width = frameWidth * pixelSize;
      const height = frameHeight * pixelSize;
      const fitRight = bounds.right + width <= window.innerWidth;
      const fitBelow = bounds.bottom + height <= window.innerHeight;
      const x = fitRight ? bounds.right : Math.max(0, Math.min(bounds.right - width, window.innerWidth - width));
      const y = fitRight ? bounds.top : fitBelow ? bounds.bottom : Math.max(0, bounds.top - height);
      typingCanvas.style.left = `${Math.floor(x / pixelSize) * pixelSize}px`;
      typingCanvas.style.top = `${Math.floor(y / pixelSize) * pixelSize}px`;
      if (frame !== lastTypingFrame) {
        drawTyping(typingContext, frame);
        lastTypingFrame = frame;
      }
      typingCanvas.hidden = false;
    }

    function render(now: number) {
      animation = 0;
      const motion = motionEnabled.current;
      if (keystroke && (!motion || now - keystroke.time >= 390 || !keystroke.field.contains(document.activeElement))) {
        keystroke = undefined;
      }
      const target = pointer ? document.elementFromPoint(pointer.x, pointer.y) : null;
      const typingField = keystroke && typingImage.naturalWidth ? keystroke.field : undefined;
      const atTypingField = Boolean(typingField?.contains(target)) && pointer?.buttons === 0;
      const keysFrame = keystroke ? typingFrame(keystroke.strike, now - keystroke.time) : 0;
      if (typingField && !atTypingField) drawTypingBesideField(typingField, keysFrame);
      else typingCanvas.hidden = true;
      if (!pointer || !target || !root.contains(target)) {
        cursor.hidden = true;
        lastPose = undefined;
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
        pose = atTypingField ? "typing" : "text";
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
      const frame = pose === "typing" ? keysFrame : tilt;
      const poseChanged = pose !== lastPose || (pose === "resize" && axis !== lastAxis);
      if (poseChanged && lastPose && motion) {
        transition = { pixels: outputPixels.slice(), hotspot: lastHotspot, start: now };
      }
      if (!motion) transition = undefined;
      const frameChanged = poseChanged || frame !== lastFrame;
      if (frameChanged) {
        frameContext.clearRect(0, 0, frameWidth, frameHeight);
        if (isHandPose(pose)) {
          frameContext.drawImage(image, handFrames[pose] * frameWidth, tilt * frameHeight, frameWidth, frameHeight,
            0, 0, frameWidth, frameHeight);
        } else if (pose === "typing") {
          drawTyping(frameContext, frame);
        } else {
          drawSymbol(frameContext, pose, axis);
        }
        goalPixels = new Uint32Array(frameContext.getImageData(0, 0, frameWidth, frameHeight).data.buffer);
        cursor.dataset.pose = pose;
        cursor.dataset.tilt = String(tilt);
        lastPose = pose;
        lastFrame = frame;
        lastAxis = axis;
      }

      const end = hotspotFor(pose);
      let hotspot = end;
      if (transition) {
        const duration = press ? 70 : 108;
        const progress = Math.min(1, ((now - transition.start) + 12) / duration);
        hotspot = {
          x: Math.round(transition.hotspot.x + (end.x - transition.hotspot.x) * progress),
          y: Math.round(transition.hotspot.y + (end.y - transition.hotspot.y) * progress),
        };
        dissolveFrame(outputPixels, transition, goalPixels, hotspot, end, progress);
        context.putImageData(output, 0, 0);
        if (progress >= 1) transition = undefined;
      } else if (frameChanged || !motion) {
        outputPixels.set(goalPixels);
        context.putImageData(output, 0, 0);
      }
      lastHotspot = hotspot;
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
      lastPose = undefined;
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
      const strike = keystroke?.field === field ? keystroke.strike + 1 : 1;
      keystroke = { field, time: performance.now(), strike };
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
