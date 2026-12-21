import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { desktopStorage } from "./desktopStorage";

export type Cell = { column: number; row: number };

function readLayout(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function saveLayout(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Changes still apply to the current desktop.
  }
}

function isCell(value: unknown): value is Cell {
  if (typeof value !== "object" || value === null || !("column" in value) || !("row" in value)) return false;
  return typeof value.column === "number" && Number.isSafeInteger(value.column) && value.column >= 0 &&
    typeof value.row === "number" && Number.isSafeInteger(value.row) && value.row >= 0;
}

const sameCell = (a: Cell, b: Cell) => a.column === b.column && a.row === b.row;

export function useDesktopLayout<Id extends string>(ids: readonly Id[]) {
  const shortcutRef = useRef<HTMLElement>(null);
  const [grid, setGrid] = useState({ columns: 1, rows: ids.length, cellWidth: 96, cellHeight: 80, compact: false });
  const [saved, setSaved] = useState(() => {
    const data = readLayout(desktopStorage.shortcuts);
    const cells: Partial<Record<Id, Cell>> = {};
    if (typeof data === "object" && data !== null) {
      for (const id of ids) {
        const value = (data as Record<string, unknown>)[id];
        if (isCell(value)) cells[id] = value;
      }
    }
    return cells;
  });
  const [tasks, setTasks] = useState<Id[]>(() => {
    const data = readLayout(desktopStorage.taskbar);
    const stored = Array.isArray(data) ? data.filter((id): id is Id => ids.includes(id)) : [];
    return [...new Set([...stored, ...ids])];
  });
  const [trashed, setTrashed] = useState<Id[]>(() => {
    const data = readLayout(desktopStorage.trash);
    return Array.isArray(data) ? ids.filter((id) => id !== "trash" && data.includes(id)) : [];
  });

  useLayoutEffect(() => {
    const element = shortcutRef.current;
    if (!element) return;
    const fit = () => {
      if (!element.clientWidth || !element.clientHeight) return;
      const style = getComputedStyle(element);
      const cellWidth = parseFloat(style.getPropertyValue("--shortcut-width"));
      const cellHeight = parseFloat(style.getPropertyValue("--shortcut-height"));
      const columns = Math.max(1, Math.floor(element.clientWidth / cellWidth));
      const rows = Math.max(Math.ceil(ids.length / columns), Math.floor(element.clientHeight / cellHeight));
      const compact = matchMedia("(max-width: 720px)").matches;
      setGrid((current) => current.columns === columns && current.rows === rows &&
        current.cellWidth === cellWidth && current.cellHeight === cellHeight && current.compact === compact
        ? current : { columns, rows, cellWidth, cellHeight, compact });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ids.length]);

  useEffect(() => saveLayout(desktopStorage.shortcuts, saved), [saved]);
  useEffect(() => saveLayout(desktopStorage.taskbar, tasks), [tasks]);
  useEffect(() => saveLayout(desktopStorage.trash, trashed), [trashed]);

  const cells = useMemo(() => {
    const slots = Array.from({ length: grid.columns * grid.rows }, (_, index) => grid.compact
      ? { column: index % grid.columns, row: Math.floor(index / grid.columns) }
      : { column: Math.floor(index / grid.rows), row: index % grid.rows });
    const layout = {} as Record<Id, Cell>;
    const occupied: Cell[] = [];
    for (const id of ids) {
      const preferred = saved[id];
      if (!preferred || preferred.column >= grid.columns || preferred.row >= grid.rows ||
          occupied.some((cell) => sameCell(cell, preferred))) continue;
      layout[id] = preferred;
      occupied.push(preferred);
    }
    for (const id of ids) {
      if (layout[id]) continue;
      const free = slots.find((candidate) => !occupied.some((cell) => sameCell(cell, candidate)))!;
      layout[id] = free;
      occupied.push(free);
    }
    return layout;
  }, [grid, ids, saved]);

  function moveShortcut(id: Id, cell: Cell) {
    const next = {
      column: Math.max(0, Math.min(grid.columns - 1, cell.column)),
      row: Math.max(0, Math.min(grid.rows - 1, cell.row)),
    };
    if (sameCell(cells[id], next)) return next;
    const swap = ids.find((item) => item !== id && sameCell(cells[item], next));
    setSaved((current) => ({
      ...current,
      [id]: next,
      ...(swap ? { [swap]: cells[id] } : {}),
    }));
    return next;
  }

  function locateCell(x: number, y: number): Cell | null {
    const bounds = shortcutRef.current?.getBoundingClientRect();
    if (!bounds || x < bounds.left || x >= bounds.right || y < bounds.top || y >= bounds.bottom) return null;
    return {
      column: Math.min(grid.columns - 1, Math.floor((x - bounds.left) / grid.cellWidth)),
      row: Math.min(grid.rows - 1, Math.floor((y - bounds.top) / grid.cellHeight)),
    };
  }

  function moveTask(id: Id, target: Id) {
    if (id === target) return;
    setTasks((current) => {
      const next = current.filter((item) => item !== id);
      next.splice(current.indexOf(target), 0, id);
      return next;
    });
  }

  function trashShortcut(id: Id) {
    if (id !== "trash") setTrashed((current) => current.includes(id) ? current : [...current, id]);
  }

  function restoreShortcut(id: Id) {
    setTrashed((current) => current.filter((item) => item !== id));
  }

  return { cells, shortcutRef, locateCell, moveShortcut, tasks, moveTask, compact: grid.compact,
    trashed, trashShortcut, restoreShortcut };
}
