import { desktopStorage } from "./desktopStorage";

export type WindowGeometry = { x: number; y: number; width?: number; height?: number };

type WindowLayout = { geometry?: WindowGeometry; maximized: boolean };

export type WindowSession<Id> = { order: Id[]; minimized: Id[] };

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function readRecord(key: string) {
  try {
    return asRecord(JSON.parse(localStorage.getItem(key) ?? "null"));
  } catch {
    return {};
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The layout still applies in this tab when storage is unavailable.
  }
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
}

export function readWindowLayout(id: string): WindowLayout {
  const saved = asRecord(readRecord(desktopStorage.windowLayout)[id]);
  const { x, y, width, height } = asRecord(saved.geometry);
  return {
    maximized: saved.maximized === true,
    geometry: finite(x) && finite(y) ? {
      x, y,
      width: finite(width) && width > 0 ? width : undefined,
      height: finite(height) && height > 0 ? height : undefined,
    } : undefined,
  };
}

export function saveWindowLayout(id: string, layout: WindowLayout) {
  const saved = readRecord(desktopStorage.windowLayout);
  store(desktopStorage.windowLayout, { ...saved, [id]: layout });
}

export function readWindowSession<Id extends string>(ids: readonly Id[], defaultApp: Id): WindowSession<Id> {
  const saved = readRecord(desktopStorage.windowSession);
  if (!Array.isArray(saved.order)) return { order: [defaultApp], minimized: [] };
  const known = new Set<string>(ids);
  const order = [...new Set(saved.order.filter((id): id is Id => typeof id === "string" && known.has(id)))];
  const hidden = Array.isArray(saved.minimized) ? saved.minimized : [];
  const minimized = order.filter((id) => hidden.includes(id));
  return { order, minimized };
}

export function saveWindowSession<Id>(session: WindowSession<Id>) {
  store(desktopStorage.windowSession, session);
}
