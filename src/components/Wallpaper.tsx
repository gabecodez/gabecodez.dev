import { useLayoutEffect, useRef } from "react";

export const wallpapers = ["Mulberry", "Lagoon", "Ember"] as const;
type WallpaperName = (typeof wallpapers)[number];

const palettes = {
  Mulberry: [0x302752, 0x6853a0, 0xa667ae, 0xf492b6, 0xffc09f, 0xffefbf],
  Lagoon: [0x132e44, 0x225469, 0x3e8490, 0x76b2a6, 0xb5d8a8, 0xf0eabb],
  Ember: [0x381e37, 0x733450, 0xad4d60, 0xe67a68, 0xffb479, 0xffe6ae],
};

type Ripple = { x: number; y: number; start: number; large: boolean };

const frameInterval = 1000 / 24;
const glassFrames = new WeakMap<HTMLCanvasElement, ImageData>();

function grain(x: number, y: number) {
  let value = Math.imul(x + 91, 0x27d4eb2d) ^ Math.imul(y + 187, 0x165667b1);
  value = Math.imul(value ^ (value >>> 15), 0x85ebca6b);
  return ((value ^ (value >>> 13)) >>> 0) / 0x100000000;
}

function smoothNoise(x: number, y: number) {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const dx = x - left;
  const dy = y - top;
  const sx = dx * dx * (3 - 2 * dx);
  const sy = dy * dy * (3 - 2 * dy);
  const topEdge = grain(left, top) * (1 - sx) + grain(left + 1, top) * sx;
  const bottomEdge = grain(left, top + 1) * (1 - sx) + grain(left + 1, top + 1) * sx;
  return topEdge * (1 - sy) + bottomEdge * sy;
}

function paintHeader(glass: HTMLCanvasElement, wallpaper: ImageData, workspace: DOMRect, pixelSize: number) {
  const header = glass.parentElement?.getBoundingClientRect();
  if (!header?.width || !header.height) return;

  // Sample the original wallpaper grid even when a window sits between pixels.
  const left = header.left - workspace.left;
  const top = header.top - workspace.top;
  const x = Math.floor(left / pixelSize);
  const y = Math.floor(top / pixelSize);
  const width = Math.ceil((left + header.width) / pixelSize) - x;
  const height = Math.ceil((top + header.height) / pixelSize) - y;
  if (glass.width !== width) glass.width = width;
  if (glass.height !== height) glass.height = height;
  glass.style.width = `${width * pixelSize}px`;
  glass.style.height = `${height * pixelSize}px`;
  glass.style.translate = `${x * pixelSize - left}px ${y * pixelSize - top}px`;

  const context = glass.getContext("2d");
  if (!context) return;
  let frosted = glassFrames.get(glass);
  if (!frosted || frosted.width !== width || frosted.height !== height) {
    frosted = context.createImageData(width, height);
    glassFrames.set(glass, frosted);
  }
  const src = wallpaper.data;
  const dest = frosted.data;
  const stride = wallpaper.width * 4;
  const reach = 2;
  // Blur in logical pixels before displaying the shared grid. This keeps the
  // result independent of browser support for composited backdrop filters.
  for (let row = 0; row < height; row++) {
    const sy = Math.max(0, Math.min(y + row, wallpaper.height - 1));
    const upper = Math.max(0, sy - reach) * stride;
    const lower = Math.min(wallpaper.height - 1, sy + reach) * stride;
    for (let col = 0; col < width; col++) {
      const sx = Math.max(0, Math.min(x + col, wallpaper.width - 1));
      const center = sy * stride + sx * 4;
      const left = sy * stride + Math.max(0, sx - reach) * 4;
      const right = sy * stride + Math.min(wallpaper.width - 1, sx + reach) * 4;
      const offset = (row * width + col) * 4;
      for (let channel = 0; channel < 3; channel++) {
        dest[offset + channel] = 0.08 * (2 * src[center + channel]! +
          src[left + channel]! + src[right + channel]! +
          src[upper + sx * 4 + channel]! + src[lower + sx * 4 + channel]!);
      }
      dest[offset + 3] = 255;
    }
  }
  context.putImageData(frosted, 0, 0);
}

export function Wallpaper({ name, pixelSize, animate, transparency }: {
  name: WallpaperName;
  pixelSize: number;
  animate: boolean;
  transparency: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const workspace = canvas?.parentElement;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !workspace || !ctx) return;
    const surface = canvas;
    const area = workspace;
    const desktop = workspace.parentElement;
    const context = ctx;

    const colors = palettes[name];
    let width = 0;
    let height = 0;
    let levels: Float32Array;
    let pixels: Uint32Array;
    let colorCodes: Uint32Array;
    let frame: ImageData;
    let ripples: Ripple[] = [];
    let animation = 0;
    let lastDraw = 0;
    let lastHover: Ripple | undefined;

    function paint(index: number, level: number) {
      const shade = Math.max(0, Math.min(colors.length - 1, Math.round(level)));
      pixels[index] = colorCodes[shade]!;
    }

    function drawBackdrop() {
      const nextWidth = Math.max(1, Math.ceil(area.clientWidth / pixelSize));
      const nextHeight = Math.max(1, Math.ceil(area.clientHeight / pixelSize));
      if (width === nextWidth && height === nextHeight) return;
      surface.width = width = nextWidth;
      surface.height = height = nextHeight;
      surface.style.width = `${width * pixelSize}px`;
      surface.style.height = `${height * pixelSize}px`;
      levels = new Float32Array(width * height);
      frame = context.createImageData(width, height);
      pixels = new Uint32Array(frame.data.buffer);
      colorCodes = new Uint32Array(new Uint8Array(colors.flatMap((color) => [
        color >> 16, (color >> 8) & 255, color & 255, 255,
      ])).buffer);
      ripples = [];
      lastHover = undefined;

      for (let y = 0; y < height; y++) {
        const v = y / height;
        for (let x = 0; x < width; x++) {
          const u = x / width;
          const distance = Math.hypot((u - 0.52) * 1.22, v * 0.94 + 0.015);
          const flow = smoothNoise(u * 21 + v * 4, v * 7);
          const texture = smoothNoise(u * 51 - v * 5, v * 24);
          const flecks = grain(x, y);
          levels[y * width + x] = 5.35 - distance * 5.9 + (flow - 0.5) * 2.0 +
            (texture - 0.5) * 0.9 + (flecks - 0.5) * 1.32;
        }
      }
      render(performance.now());
    }

    function idleWave(y: number, now: number) {
      if (!animate) return 0;
      const phase = now / 950;
      return Math.sin(y * 0.09 - phase) * 0.1 + Math.sin(y * 0.037 + phase * 0.66) * 0.04;
    }

    function drawRipple(ripple: Ripple, now: number) {
      const duration = ripple.large ? 1550 : 680;
      const progress = Math.max(0, (now - ripple.start) / duration);
      const maxRadius = ripple.large ? Math.hypot(width, height) * 0.84 : 64 / pixelSize;
      const radius = 4 + maxRadius * (ripple.large ? progress ** 0.82 : progress);
      const feather = (ripple.large ? 94 : 14) / pixelSize;
      const strength = ripple.large ? 2.65 * (1 - progress) ** 0.65 : 0.32 * (1 - progress);
      const echoOffset = ripple.large ? Math.min(radius, 82 / pixelSize) : 0;
      const reach = radius + feather;
      for (let y = Math.max(0, Math.floor(ripple.y - reach)); y < Math.min(height, ripple.y + reach); y++) {
        const drift = idleWave(y, now);
        for (let x = Math.max(0, Math.floor(ripple.x - reach)); x < Math.min(width, ripple.x + reach); x++) {
          const distance = Math.hypot(x - ripple.x, y - ripple.y);
          const ring = (distance - radius) / feather;
          const echo = (distance - radius + echoOffset) / (feather * 0.52);
          const wave = Math.abs(ring) < 1 ? Math.sin(ring * Math.PI) : 0;
          const trailing = ripple.large && Math.abs(echo) < 1 && progress > 0.07
            ? Math.sin(echo * Math.PI) * Math.min(0.62, (progress - 0.07) * 5)
            : 0;
          if (wave === 0 && trailing === 0) continue;
          const index = y * width + x;
          paint(index, levels[index]! + drift + (wave + trailing) * strength);
        }
      }
    }

    function render(now: number) {
      lastDraw = now;
      for (let y = 0; y < height; y++) {
        const drift = idleWave(y, now);
        const start = y * width;
        for (let index = start; index < start + width; index++) {
          paint(index, levels[index]! + drift);
        }
      }
      ripples = ripples.filter((ripple) => now - ripple.start < (ripple.large ? 1550 : 680));
      for (const ripple of ripples) drawRipple(ripple, now);

      context.putImageData(frame, 0, 0);
      if (transparency) {
        const bounds = area.getBoundingClientRect();
        area.querySelectorAll<HTMLCanvasElement>(".window__glass").forEach((glass) => {
          paintHeader(glass, frame, bounds, pixelSize);
        });
      }
    }

    function tick(now: number) {
      animation = 0;
      if (now - lastDraw >= frameInterval - 2 || !animate) render(now);
      if (animate) schedule();
    }

    function schedule() {
      if (!animation) animation = requestAnimationFrame(tick);
    }

    function rippleAt(event: PointerEvent, large: boolean) {
      if (!animate) return;
      const bounds = area.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / pixelSize;
      const y = (event.clientY - bounds.top) / pixelSize;
      const start = performance.now();
      if (!large && lastHover && (start - lastHover.start < 135 ||
          Math.hypot(x - lastHover.x, y - lastHover.y) * pixelSize < 24)) return;

      const ripple = { x, y, start, large };
      if (!large) lastHover = ripple;
      ripples = [...ripples.slice(-8), ripple];
      schedule();
    }

    function movePointer(event: PointerEvent) {
      if (event.pointerType !== "touch" && !event.buttons) rippleAt(event, false);
    }

    function pressPointer(event: PointerEvent) {
      if (event.isPrimary && event.button === 0) rippleAt(event, true);
    }

    drawBackdrop();
    schedule();
    const resize = new ResizeObserver(drawBackdrop);
    resize.observe(area);
    const windows = new MutationObserver((changes) => {
      if (transparency && !animate && changes.some(({ target }) => target instanceof HTMLElement &&
        target.matches(".desktop__windows, .window"))) schedule();
    });
    windows.observe(area, { childList: true, attributes: true, subtree: true, attributeFilter: ["style", "hidden", "data-active", "data-maximized"] });
    area.addEventListener("pointermove", movePointer);
    desktop?.addEventListener("pointerdown", pressPointer);
    return () => {
      resize.disconnect();
      windows.disconnect();
      area.removeEventListener("pointermove", movePointer);
      desktop?.removeEventListener("pointerdown", pressPointer);
      cancelAnimationFrame(animation);
    };
  }, [name, pixelSize, animate, transparency]);

  return <canvas ref={ref} className="desktop__wallpaper pixel" aria-hidden="true" />;
}
