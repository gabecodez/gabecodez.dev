export const desktopStorage = {
  accessibility: "gabecodez.desktop.accessibility",
  calendar: "gabecodez.desktop.calendar",
  notes: "gabecodez.desktop.notes",
  pets: "gabecodez.desktop.pets",
  shortcuts: "gabecodez.desktop.shortcuts",
  taskbar: "gabecodez.desktop.taskbar",
  wallpaper: "gabecodez.desktop.wallpaper",
} as const;

export function clearDesktopStorage() {
  for (const key of Object.values(desktopStorage)) {
    localStorage.removeItem(key);
  }
}
