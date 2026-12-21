export const desktopStorage = {
  accessibility: "gabecodez.desktop.accessibility",
  calendar: "gabecodez.desktop.calendar",
  notes: "gabecodez.desktop.notes",
  pets: "gabecodez.desktop.pets",
  shortcuts: "gabecodez.desktop.shortcuts",
  taskbar: "gabecodez.desktop.taskbar",
  trash: "gabecodez.desktop.trash",
  wallpaper: "gabecodez.desktop.wallpaper",
  windowLayout: "gabecodez.desktop.window-layout",
  windowSession: "gabecodez.desktop.window-session",
} as const;

export function clearDesktopStorage() {
  for (const key of Object.values(desktopStorage)) {
    localStorage.removeItem(key);
  }
}
