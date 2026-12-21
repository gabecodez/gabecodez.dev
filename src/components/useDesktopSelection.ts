import { useRef, useState, type PointerEvent } from "react";

type Point = { x: number; y: number };
type Selection = { left: number; top: number; width: number; height: number };

export const desktopDragThreshold = 4;

function localPoint(event: PointerEvent<HTMLDivElement>, bounds: DOMRect): Point {
  return {
    x: Math.min(bounds.width, Math.max(0, event.clientX - bounds.left)),
    y: Math.min(bounds.height, Math.max(0, event.clientY - bounds.top)),
  };
}

export function useDesktopSelection() {
  const drag = useRef<{ pointerId: number; start: Point } | null>(null);
  const [area, setArea] = useState<Selection | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  function clear() {
    setSelected((current) => current.length ? [] : current);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || event.pointerType === "touch") return;
    const workspace = event.currentTarget;
    if (event.target !== workspace && event.target !== workspace.querySelector(".desktop__shortcuts")) return;
    event.preventDefault();
    clear();
    drag.current = {
      pointerId: event.pointerId,
      start: localPoint(event, workspace.getBoundingClientRect()),
    };
    workspace.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const workspace = event.currentTarget;
    const bounds = workspace.getBoundingClientRect();
    const point = localPoint(event, bounds);
    const { start } = current;
    if (!area && Math.hypot(point.x - start.x, point.y - start.y) < desktopDragThreshold) return;

    const left = Math.min(point.x, start.x);
    const top = Math.min(point.y, start.y);
    const right = Math.max(point.x, start.x);
    const bottom = Math.max(point.y, start.y);
    setArea({ left, top, width: right - left, height: bottom - top });

    const hits = Array.from(workspace.querySelectorAll<HTMLElement>(".shortcut")).filter((shortcut) => {
      const icon = shortcut.getBoundingClientRect();
      return icon.width > 0 && icon.height > 0 &&
        icon.left < bounds.left + right && icon.right > bounds.left + left &&
        icon.top < bounds.top + bottom && icon.bottom > bounds.top + top;
    });
    setSelected(hits.map((shortcut) => shortcut.id));
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    setArea(null);
  }

  return { area, selected, clear, handlers: {
    onPointerDown,
    onPointerMove,
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
  } };
}
