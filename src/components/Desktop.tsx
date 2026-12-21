import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Accessibility as AccessibilityIcon, Calculator as CalculatorIcon, CalendarDays, Gamepad2, Monitor, NotebookPen, PawPrint, RotateCcw, Terminal as TerminalIcon, Trash2 } from "lucide-react";
import logo from "../logo.svg";
import { AccessibilityDialog } from "./AccessibilityDialog";
import { Calculator } from "./Calculator";
import { Calendar } from "./Calendar";
import { useDesktopPets } from "./desktopPets";
import { DesktopScrollArea } from "./DesktopScrollArea";
import { desktopStorage } from "./desktopStorage";
import { DesktopArrangement, type DesktopItem } from "./DesktopArrangement";
import { DesktopContextMenu, type DesktopContextAction } from "./DesktopContextMenu";
import { DesktopWindow, type WindowArrangement } from "./DesktopWindow";
import { HandCursor } from "./HandCursor";
import { Notes } from "./Notes";
import { PetManager } from "./PetManager";
import { PetYard, type PetYardHandle } from "./PetYard";
import { PortfolioReader } from "./PortfolioReader";
import { ResetDesktopDialog } from "./ResetDesktopDialog";
import { SignalCatch } from "./SignalCatch";
import { Terminal } from "./Terminal";
import { Wallpaper, wallpapers } from "./Wallpaper";
import { useDesktopLayout } from "./useDesktopLayout";
import { useReorderDrag } from "./useReorderDrag";
import { useDesktopGrid } from "./useDesktopGrid";
import { useDesktopSelection } from "./useDesktopSelection";
import { useAccessibility, type Accessibility } from "./useAccessibility";
import { readWindowSession, saveWindowSession } from "./windowStorage";

const apps = {
  portfolio: { name: "Portfolio", title: "gabecodez.dev", position: { x: -14, y: -12 } },
  calculator: { name: "Calculator", title: "Calculator", position: { x: 260, y: 28 } },
  notes: { name: "Notes", title: "Notes", position: { x: 155, y: -54 } },
  calendar: { name: "Calendar", title: "Calendar", position: { x: 380, y: 135 } },
  pets: { name: "Desktop Pets", title: "Desktop Pets", position: { x: 215, y: 70 } },
  terminal: { name: "Terminal", title: "Terminal", position: { x: 36, y: 28 } },
  arcade: { name: "Signal Catch", title: "Signal Catch", position: { x: 132, y: 4 } },
  trash: { name: "Trash", title: "Trash", position: { x: 180, y: 52 } },
};
type AppId = keyof typeof apps;
type ContextTarget = { trigger: string; x: number; y: number } &
  ({ kind: "desktop" } | { kind: "shortcut" | "window" | "taskbar"; app: AppId });
const appIds = Object.keys(apps) as AppId[];

function AppIcon({ id }: { id: AppId }) {
  if (id === "portfolio") {
    return <img className="pixel" src={logo} alt="" draggable={false} />;
  }
  const Icon = {
    calculator: CalculatorIcon, notes: NotebookPen, calendar: CalendarDays,
    pets: PawPrint, terminal: TerminalIcon, arcade: Gamepad2, trash: Trash2,
  }[id];
  return <Icon aria-hidden="true" />;
}

function StartIcon() {
  return <span className="start-icon" aria-hidden="true" />;
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const shortDateFormat = new Intl.DateTimeFormat(undefined, { calendar: "gregory", month: "short", day: "numeric" });
const longDateFormat = new Intl.DateTimeFormat(undefined, { calendar: "gregory", dateStyle: "full" });

function Clock({ onOpen }: { onOpen: () => void }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const time = timeFormat.format(now);
  const date = longDateFormat.format(now);

  return (
    <button
      type="button"
      id="desktop-clock"
      className="btn taskbar__clock"
      aria-label={"Open calendar, " + time + ", " + date}
      title={date}
      onClick={onOpen}
    >
      <time dateTime={now.toISOString()}>
        <span>{time}</span>
        <span className="taskbar__date">{shortDateFormat.format(now)}</span>
      </time>
    </button>
  );
}

export function Desktop({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  return (
    <DesktopView key={revision} afterReset={revision > 0} onReset={() => setRevision((current) => current + 1)}>
      {children}
    </DesktopView>
  );
}

function DesktopView({ children, afterReset, onReset }: {
  children: ReactNode;
  afterReset: boolean;
  onReset: () => void;
}) {
  const settings = useAccessibility();
  const [switched, setSwitched] = useState(false);

  function switchView() {
    setSwitched(true);
    settings.setPreference("readingView", !settings.preferences.readingView);
  }

  if (settings.preferences.readingView) {
    return <PortfolioReader settings={settings} focusOnEntry={switched} switchView={switchView}>{children}</PortfolioReader>;
  }

  return (
    <DesktopSession settings={settings} focusOnMount={afterReset || switched} onReset={onReset} switchView={switchView}>
      {children}
    </DesktopSession>
  );
}

function DesktopSession({ children, settings, focusOnMount, onReset, switchView }: {
  children: ReactNode;
  settings: Accessibility;
  focusOnMount: boolean;
  onReset: () => void;
  switchView: () => void;
}) {
  const [windowSession, setWindowSession] = useState(() => readWindowSession(appIds, "portfolio"));
  const lastSavedSession = useRef(windowSession);
  const { order, minimized } = windowSession;
  const [showDesktop, setShowDesktop] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextTarget | null>(null);
  const [dialog, setDialog] = useState<"accessibility" | "reset" | null>(null);
  const [wallpaper, setWallpaper] = useState(() => {
    try {
      const saved = localStorage.getItem(desktopStorage.wallpaper);
      return wallpapers.find((option) => option === saved) ?? wallpapers[0];
    } catch {
      return wallpapers[0];
    }
  });
  const pixelSize = useDesktopGrid();
  const desktopPets = useDesktopPets();
  const petYard = useRef<PetYardHandle>(null);
  const selection = useDesktopSelection();
  const layout = useDesktopLayout(appIds);
  const shortcutIds = appIds.filter((id) => !layout.trashed.includes(id));
  const taskIds = layout.tasks.filter((id) => order.includes(id));
  const shortcutDrag = useReorderDrag((x, y) =>
    document.elementFromPoint(x, y)?.closest("#trash-shortcut") ? "trash" as const : layout.locateCell(x, y),
  (id: AppId, target) => {
    if (target === "trash") trashShortcut(id);
    else layout.moveShortcut(id, target);
  });
  const taskDrag = useReorderDrag((x, y) => {
    const item = document.elementFromPoint(x, y)?.closest<HTMLButtonElement>(".taskbar__app");
    return taskIds.find((id) => item?.id === id + "-task") ?? null;
  }, layout.moveTask);
  const launcher = useRef<HTMLDivElement>(null);
  const focusTarget = useRef<string | null>(focusOnMount ? "desktop-start" : null);
  const revealTarget = useRef<AppId | null>(null);
  const settingsTrigger = useRef("desktop-start");
  const windows = useRef(new Map<AppId, WindowArrangement>());
  const active = showDesktop ? undefined : order.findLast((id) => !minimized.includes(id));
  const canShowDesktop = order.some((id) => !minimized.includes(id));

  useLayoutEffect(() => {
    if (lastSavedSession.current === windowSession) return;
    saveWindowSession(windowSession);
    lastSavedSession.current = windowSession;
  }, [windowSession]);

  useLayoutEffect(() => {
    const app = revealTarget.current;
    revealTarget.current = null;
    if (app) windows.current.get(app)?.revealIfNeeded();
    const id = focusTarget.current;
    if (!id) return;
    focusTarget.current = null;
    document.getElementById(id)?.focus({ preventScroll: id !== "intro-heading" });
  });

  useEffect(() => {
    if (!menuOpen) return;

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !launcher.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setMenuOpen(false);
      document.getElementById("desktop-start")?.focus();
    }

    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape, true);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape, true);
    };
  }, [menuOpen]);

  function selectWallpaper(value: string) {
    const option = wallpapers.find((item) => item === value);
    if (!option) return;
    setWallpaper(option);
    try {
      localStorage.setItem(desktopStorage.wallpaper, option);
    } catch {
      // The selected wallpaper still applies for this visit.
    }
  }

  function activate(id: AppId) {
    setWindowSession((current) => current.order.at(-1) === id ? current : {
      ...current, order: [...current.order.filter((app) => app !== id), id],
    });
  }

  function openApp(id: AppId, focusId?: string) {
    selection.clear();
    revealTarget.current = id;
    focusTarget.current = focusId ?? (id === "calculator" ? "calculator-keypad" : id === "terminal" ? "terminal-command" : `${id}-window`);
    setMenuOpen(false);
    setShowDesktop(false);
    setWindowSession((current) => ({
      order: [...current.order.filter((app) => app !== id), id],
      minimized: current.minimized.filter((app) => app !== id),
    }));
  }

  function hideApp(id: AppId, close: boolean) {
    if (close) {
      focusTarget.current = id === "calendar" ? "desktop-clock" : "desktop-start";
    }
    if (!close) focusTarget.current = `${id}-task`;
    setWindowSession((current) => ({
      order: close ? current.order.filter((app) => app !== id) : current.order,
      minimized: close ? current.minimized.filter((app) => app !== id) : [...new Set([...current.minimized, id])],
    }));
  }

  function toggleMenu() {
    if (!menuOpen) focusTarget.current = "start-portfolio";
    setMenuOpen(!menuOpen);
  }

  function showSettings(trigger: string) {
    settingsTrigger.current = trigger;
    setMenuOpen(false);
    setDialog("accessibility");
  }

  function requestReset() {
    settingsTrigger.current = "desktop-start";
    setMenuOpen(false);
    setDialog("reset");
  }

  function closeDialog() {
    focusTarget.current = settingsTrigger.current;
    setDialog(null);
  }

  function requestContextMenu(target: EventTarget, point?: { x: number; y: number }) {
    if (dialog || !(target instanceof HTMLElement || target instanceof SVGElement)) return false;
    const shortcut = target.closest<HTMLElement>(".shortcut");
    const task = target.closest<HTMLElement>(".taskbar__app");
    const win = target.closest(".window__bar")?.closest<HTMLElement>(".window") ??
      (!point && target.matches(".window") ? target : null);
    const trigger = shortcut ?? task ?? win ?? (target.id === "desktop-workspace" ? target : null);
    if (!trigger) return false;
    const bounds = trigger.getBoundingClientRect();
    const position = point ?? { x: bounds.left + 8, y: bounds.top + Math.min(30, bounds.height) };
    const anchor = { ...position, trigger: trigger.id };
    if (shortcut || task || win) {
      const suffix = shortcut ? "-shortcut" : task ? "-task" : "-window";
      const app = appIds.find((id) => id + suffix === trigger.id);
      if (!app) return false;
      setContextMenu({ ...anchor, app, kind: shortcut ? "shortcut" : task ? "taskbar" : "window" });
    } else {
      setContextMenu({ ...anchor, kind: "desktop" });
    }
    setMenuOpen(false);
    return true;
  }

  function dismissContextMenu(restoreFocus: boolean) {
    if (restoreFocus && contextMenu) focusTarget.current = contextMenu.trigger;
    setContextMenu(null);
  }

  function contextActions(menu: ContextTarget): DesktopContextAction[] {
    if (menu.kind === "desktop") {
      return [
        ...(canShowDesktop ? [{ label: showDesktop ? "Restore windows" : "Show desktop", run: () => setShowDesktop(!showDesktop) }] : []),
        { label: "Next wallpaper", run: () => selectWallpaper(wallpapers[(wallpapers.indexOf(wallpaper) + 1) % wallpapers.length]!) },
        { label: "Accessibility settings", run: () => showSettings(menu.trigger) },
      ];
    }
    const { app } = menu;
    if (menu.kind === "shortcut") {
      return [
        { label: "Open", run: () => openApp(app) },
        ...(app === "trash" ? [] : [{ label: "Move to Trash", run: () => {
          trashShortcut(app);
          focusTarget.current = "trash-shortcut";
        } }]),
      ];
    }
    return [
      ...(menu.kind === "taskbar" ? [{ label: "Open", run: () => openApp(app) }] : []),
      ...(!showDesktop && !minimized.includes(app) ? [{ label: "Minimize", run: () => hideApp(app, false) }] : []),
      { label: "Close", run: () => hideApp(app, true) },
    ];
  }

  function arrangeItem(item: DesktopItem<AppId>, x: number, y: number, resize: boolean) {
    const { id, name, kind } = item;
    if (kind === "window") {
      return windows.current.get(id)?.adjust(x * 32, y * 32, resize) ?? "The window is unavailable.";
    }
    if (kind === "shortcut") {
      const { column, row } = layout.cells[id];
      const next = layout.moveShortcut(id, { column: column + x, row: row + y });
      return `${name} shortcut: column ${next.column + 1}, row ${next.row + 1}.`;
    }
    const index = taskIds.indexOf(id);
    const target = taskIds[index + x];
    if (target) layout.moveTask(id, target);
    return `${name}: taskbar position ${(target ? index + x : index) + 1}.`;
  }

  const arrangementItems: DesktopItem<AppId>[] = [
    ...order.filter((id) => !layout.compact && !showDesktop && !minimized.includes(id)).map((id) => ({
      id, name: apps[id].name, kind: "window" as const,
    })),
    ...shortcutIds.map((id) => ({ id, name: apps[id].name, kind: "shortcut" as const })),
    ...taskIds.map((id) => ({ id, name: apps[id].name, kind: "taskbar" as const })),
  ];

  function trashShortcut(id: AppId) {
    if (id === "trash") return;
    const focused = document.activeElement?.id === `${id}-shortcut`;
    if (focused) focusTarget.current = "trash-shortcut";
    selection.clear();
    layout.trashShortcut(id);
  }

  function moveShortcutWithKeys(event: ReactKeyboardEvent<HTMLButtonElement>, id: AppId) {
    if (event.key === "Delete" && id !== "trash") {
      event.preventDefault();
      trashShortcut(id);
      return;
    }
    if (!event.altKey) return;
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const { column, row } = layout.cells[id];
    layout.moveShortcut(id, { column: column + step[0], row: row + step[1] });
  }

  function moveTaskWithKeys(event: ReactKeyboardEvent<HTMLButtonElement>, id: AppId) {
    if (!event.altKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    const target = taskIds[taskIds.indexOf(id) + (event.key === "ArrowLeft" ? -1 : 1)];
    if (target) layout.moveTask(id, target);
  }

  const contents = {
    portfolio: children,
    calculator: <Calculator />,
    notes: <Notes />,
    calendar: <Calendar />,
    terminal: <Terminal apps={apps} onOpen={(id) => {
      if (appIds.includes(id as AppId)) openApp(id as AppId);
    }} />,
    arcade: <SignalCatch foreground={active === "arcade" && !menuOpen && !dialog} motion={settings.motion} />,
    trash: <DesktopScrollArea className="window__body trash">
      <p>Drag a desktop shortcut onto the Trash icon or press Delete while the shortcut is focused.</p>
      {layout.trashed.length === 0 ? <p>Trash is empty.</p> : (
        <ul aria-label="Trashed shortcuts">
          {layout.trashed.map((id) => (
            <li key={id}>
              <span>{apps[id].name}</span>
              <button className="btn" type="button" aria-label={`Restore ${apps[id].name}`} onClick={() => {
                focusTarget.current = "trash-window";
                layout.restoreShortcut(id);
              }}>Restore</button>
            </li>
          ))}
        </ul>
      )}
    </DesktopScrollArea>,
    pets: <PetManager
      pets={desktopPets.pets}
      saved={desktopPets.saved}
      onAdd={desktopPets.add}
      onRemove={desktopPets.remove}
      onPet={(id) => petYard.current?.pet(id)}
      onThrow={(id, toy) => petYard.current?.toss(id, toy)}
      onToss={(id) => petYard.current?.tossPet(id)}
    />,
  };

  return (
    <div
      className="desktop"
      data-wallpaper={wallpaper}
      data-motion={settings.motion}
      data-ripples={settings.ripples}
      data-high-contrast={settings.highContrast}
      data-opaque={!settings.transparency}
      data-system-cursor={settings.systemCursor}
      data-reordering={Boolean(shortcutDrag.drag || taskDrag.drag)}
      data-drop-blocked={(shortcutDrag.drag ?? taskDrag.drag)?.target === null}
      onDragStart={(event) => event.preventDefault()}
      onContextMenu={(event) => {
        if (event.defaultPrevented) return;
        if (requestContextMenu(event.target, { x: event.clientX, y: event.clientY })) event.preventDefault();
      }}
      style={{ "--desktop-pixel": pixelSize + "px" } as CSSProperties}
      onKeyDown={(event) => {
        if (!event.defaultPrevented && (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) &&
            requestContextMenu(event.target)) event.preventDefault();
        if (event.key === "Escape" && !event.defaultPrevented) selection.clear();
      }}
    >
      <nav className="desktop-skip-group" aria-label="Quick access" inert={dialog !== null} aria-hidden={dialog !== null}>
        <a className="desktop-skip" href="#intro-heading" tabIndex={0} onClick={(event) => {
          event.preventDefault();
          openApp("portfolio", "intro-heading");
        }}>Skip to portfolio</a>
        <button className="desktop-skip" id="desktop-accessibility" type="button" aria-haspopup="dialog"
          onClick={() => showSettings("desktop-accessibility")}>Accessibility settings</button>
        <button className="desktop-skip" type="button" onClick={switchView}>Open plain portfolio</button>
      </nav>
      <div
        id="desktop-workspace"
        className="desktop__workspace"
        role="group"
        aria-label="Desktop workspace"
        tabIndex={0}
        data-has-pets={desktopPets.pets.length > 0}
        data-mobile-pets={!active || active === "pets"}
        inert={dialog !== null}
        aria-hidden={dialog !== null}
        {...selection.handlers}
      >
        {!settings.highContrast && <Wallpaper
          name={wallpaper}
          pixelSize={pixelSize}
          animate={settings.ripples}
          transparency={settings.transparency}
        />}
        {selection.area && <div className="desktop__selection" style={selection.area} aria-hidden="true" />}
        <nav ref={layout.shortcutRef} className="desktop__shortcuts" aria-label="Desktop shortcuts">
          {shortcutDrag.drag?.target && shortcutDrag.drag.target !== "trash" && (
            <div
              className="shortcut__drop"
              aria-hidden="true"
              style={{ gridColumn: shortcutDrag.drag.target.column + 1, gridRow: shortcutDrag.drag.target.row + 1 }}
            />
          )}
          {shortcutIds.map((id) => (
            <button
              key={id}
              id={`${id}-shortcut`}
              className="shortcut"
              data-selected={selection.selected.includes(id + "-shortcut")}
              data-dragging={shortcutDrag.drag?.id === id}
              data-trash-target={id === "trash" && shortcutDrag.drag?.id !== "trash" && shortcutDrag.drag?.target === "trash"}
              style={{ gridColumn: layout.cells[id].column + 1, gridRow: layout.cells[id].row + 1 }}
              aria-keyshortcuts={`Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown${id === "trash" ? "" : " Delete"}`}
              type="button"
              onKeyDown={(event) => moveShortcutWithKeys(event, id)}
              {...shortcutDrag.bind(id)}
              onClick={() => openApp(id)}
            >
              <span className={`shortcut__icon shortcut__icon--${id}`}><AppIcon id={id} /></span>
              <span>{apps[id].name}</span>
            </button>
          ))}
        </nav>
        <div className="desktop__windows">
          {appIds.filter((id) => order.includes(id)).map((id) => (
            <DesktopWindow
              key={id}
              id={id}
              arrangementRef={(handle) => {
                if (handle) windows.current.set(id, handle);
                else windows.current.delete(id);
              }}
              title={apps[id].title}
              icon={<span className="window__icon"><AppIcon id={id} /></span>}
              initialPosition={apps[id].position}
              layer={order.indexOf(id) + 1}
              active={active === id}
              hidden={showDesktop || minimized.includes(id)}
              onActivate={() => activate(id)}
              onMinimize={() => hideApp(id, false)}
              onClose={() => hideApp(id, true)}
            >
              {contents[id]}
            </DesktopWindow>
          ))}
        </div>
        {desktopPets.pets.length > 0 && <PetYard pets={desktopPets.pets} pixelSize={pixelSize} ref={petYard} motion={settings.motion} />}
      </div>

      <footer className="taskbar" aria-label="Desktop taskbar" inert={dialog !== null} aria-hidden={dialog !== null}>
        <div
          className="taskbar__launcher"
          ref={launcher}
          onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
              setMenuOpen(false);
            }
          }}
        >
          <button
            className="btn taskbar__start"
            id="desktop-start"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="start-menu"
            onClick={toggleMenu}
          >
            <StartIcon />
            Start
          </button>
          <nav className="start-menu" id="start-menu" aria-label="Start menu" hidden={!menuOpen}>
            <DesktopScrollArea className="start-menu__content">
              <div className="start-menu__title"><StartIcon />gabecodez.dev</div>
              {appIds.map((id) => (
                <button className="start-menu__app" id={`start-${id}`} key={id} type="button" onClick={() => openApp(id)}>
                  <AppIcon id={id} />
                  {apps[id].name}
                </button>
              ))}
              <label className="start-menu__wallpaper">
                Wallpaper
                <select value={wallpaper} onChange={(event) => selectWallpaper(event.target.value)}>
                  {wallpapers.map((option) => <option key={option}>{option}</option>)}
                </select>
              </label>
              <button className="start-menu__app start-menu__reset" type="button" aria-haspopup="dialog"
                onClick={() => showSettings("desktop-start")}>
                <AccessibilityIcon aria-hidden="true" />
                Accessibility settings
              </button>
              <button className="start-menu__app start-menu__reset" type="button" aria-haspopup="dialog" onClick={requestReset}>
                <RotateCcw aria-hidden="true" />
                Reset desktop…
              </button>
            </DesktopScrollArea>
          </nav>
        </div>

        <div className="taskbar__apps" role="group" aria-label="Open apps">
          {taskIds.map((id) => (
            <button
              className="btn taskbar__app"
              id={`${id}-task`}
              key={id}
              type="button"
              data-dragging={taskDrag.drag?.id === id}
              data-drop-target={taskDrag.drag?.target === id && taskDrag.drag.id !== id}
              aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
              onKeyDown={(event) => moveTaskWithKeys(event, id)}
              {...taskDrag.bind(id)}
              aria-label={apps[id].name}
              aria-controls={`${id}-window`}
              aria-pressed={id === active}
              title={apps[id].name}
              onClick={() => {
                if (id !== active) openApp(id);
                else if (!windows.current.get(id)?.revealIfNeeded()) hideApp(id, false);
              }}
            >
              <AppIcon id={id} />
              <span>{apps[id].name}</span>
            </button>
          ))}
        </div>

        <div className="taskbar__tray">
          <button
            className="btn taskbar__access"
            type="button"
            id="taskbar-accessibility"
            aria-label="Accessibility settings"
            aria-haspopup="dialog"
            title="Accessibility settings"
            onClick={() => showSettings("taskbar-accessibility")}
          >
            <AccessibilityIcon aria-hidden="true" />
          </button>
          <button
            className="btn taskbar__desktop"
            type="button"
            aria-label="Show desktop"
            title={showDesktop ? "Restore windows" : "Show desktop"}
            aria-pressed={showDesktop}
            disabled={!canShowDesktop}
            onClick={() => setShowDesktop((current) => !current)}
          >
            <Monitor aria-hidden="true" />
          </button>
          <Clock onOpen={() => openApp("calendar")} />
        </div>
      </footer>
      {contextMenu && <DesktopContextMenu
        x={contextMenu.x}
        y={contextMenu.y}
        label={contextMenu.kind === "desktop" ? "Desktop actions" : `${apps[contextMenu.app].name} actions`}
        actions={contextActions(contextMenu)}
        onDismiss={dismissContextMenu}
      />}
      {dialog === "reset" && <ResetDesktopDialog onCancel={closeDialog} onReset={onReset} />}
      {dialog === "accessibility" && (
        <AccessibilityDialog settings={settings} onClose={closeDialog} switchView={switchView}>
          <DesktopArrangement items={arrangementItems} onAdjust={arrangeItem} />
        </AccessibilityDialog>
      )}
      {!settings.systemCursor && <HandCursor pixelSize={pixelSize} motion={settings.motion} />}
    </div>
  );
}
