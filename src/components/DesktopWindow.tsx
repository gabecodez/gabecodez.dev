import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import logo from "../logo.svg";

type Position = { x: number; y: number };
type Geometry = Position & { width?: number; height?: number };
type Visibility = "open" | "minimized" | "closed";
type Gesture = {
  id: number;
  kind: "move" | "resize";
  pointer: Position;
  origin: Geometry;
  bounds: DOMRect;
  moved: boolean;
};

const defaultGeometry: Geometry = { x: 0, y: 0 };

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function constrainPosition(element: HTMLElement, position: Position): Position {
  const { clientWidth, clientHeight } = document.documentElement;
  const margin = Math.max(0, (clientWidth - element.offsetWidth) / 2);
  const titleHeight = element.firstElementChild?.clientHeight ?? 0;

  return {
    x: clamp(position.x, -margin, margin),
    y: clamp(
      position.y,
      -element.offsetTop,
      Math.max(0, clientHeight - element.offsetTop - titleHeight - 8),
    ),
  };
}

function resizeWindow(
  element: HTMLElement,
  geometry: Geometry,
  bounds: DOMRect,
  dx: number,
  dy: number,
): Geometry {
  const { clientWidth, clientHeight } = document.documentElement;
  const desktop = element.parentElement;
  const padding = desktop
    ? parseFloat(getComputedStyle(desktop).paddingLeft)
    : 0;
  const availableWidth = clientWidth - padding * 2;
  const maxWidth = Math.min(availableWidth, clientWidth - bounds.left);
  const width = clamp(bounds.width + dx, Math.min(300, maxWidth), maxWidth);
  const height = clamp(
    bounds.height + dy,
    180,
    Math.max(clientHeight, bounds.height),
  );

  return {
    x: geometry.x + (width - bounds.width) / 2,
    y: geometry.y,
    width,
    height,
  };
}

export function DesktopWindow({ children }: { children: ReactNode }) {
  const [visibility, setVisibility] = useState<Visibility>("open");
  const [maximized, setMaximized] = useState(false);
  const [geometry, setGeometry] = useState(defaultGeometry);
  const [moving, setMoving] = useState(false);
  const windowRef = useRef<HTMLElement>(null);
  const minimizeRef = useRef<HTMLButtonElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const focusAfterChange = useRef(false);
  const gesture = useRef<Gesture | null>(null);
  const suppressDoubleClick = useRef(false);
  const savedScroll = useRef({ page: 0, body: 0 });

  useLayoutEffect(() => {
    const element = windowRef.current;
    if (!element) return;

    if (focusAfterChange.current) {
      focusAfterChange.current = false;
      if (visibility === "open") {
        minimizeRef.current?.focus({ preventScroll: true });
        window.scrollTo(0, savedScroll.current.page);
        const body = element.querySelector(".window__body");
        if (body) body.scrollTop = savedScroll.current.body;
      } else {
        launcherRef.current?.focus({ preventScroll: true });
      }
    }

    if (visibility !== "open" || maximized) return;

    const fitWindow = () => {
      setGeometry((current) => {
        const position = constrainPosition(element, current);
        return position.x === current.x && position.y === current.y
          ? current
          : { ...current, ...position };
      });
    };

    fitWindow();
    window.addEventListener("resize", fitWindow);
    return () => window.removeEventListener("resize", fitWindow);
  }, [visibility, maximized]);

  function hideWindow(next: "minimized" | "closed") {
    const body = windowRef.current?.querySelector(".window__body");
    savedScroll.current =
      next === "minimized"
        ? { page: window.scrollY, body: body?.scrollTop ?? 0 }
        : { page: 0, body: 0 };
    if (next === "closed") {
      setGeometry(defaultGeometry);
      setMaximized(false);
    }
    focusAfterChange.current = true;
    setVisibility(next);
  }

  function toggleMaximize() {
    setMaximized((current) => !current);
    window.scrollTo(0, 0);
  }

  function startGesture(
    event: PointerEvent<HTMLElement>,
    kind: Gesture["kind"],
  ) {
    const element = windowRef.current;
    if (!element || !event.isPrimary || event.button !== 0) return;
    suppressDoubleClick.current = false;
    if (maximized) return;

    gesture.current = {
      id: event.pointerId,
      kind,
      pointer: { x: event.clientX, y: event.clientY },
      origin: geometry,
      bounds: element.getBoundingClientRect(),
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function updateGesture(event: PointerEvent<HTMLElement>) {
    const start = gesture.current;
    const element = windowRef.current;
    if (!start || start.id !== event.pointerId || !element) return;

    const dx = event.clientX - start.pointer.x;
    const dy = event.clientY - start.pointer.y;
    if (!start.moved && Math.hypot(dx, dy) < 3) return;
    start.moved = true;
    suppressDoubleClick.current = true;

    if (start.kind === "resize") {
      setGeometry(resizeWindow(element, start.origin, start.bounds, dx, dy));
    } else {
      setMoving(true);
      setGeometry({
        ...start.origin,
        ...constrainPosition(element, {
          x: start.origin.x + dx,
          y: start.origin.y + dy,
        }),
      });
    }
  }

  function endGesture(event: PointerEvent<HTMLElement>) {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = null;
    setMoving(false);
  }

  function resizeWithKeyboard(event: KeyboardEvent<HTMLButtonElement>) {
    const element = windowRef.current;
    if (!element) return;
    const steps: Record<string, Position> = {
      ArrowLeft: { x: -16, y: 0 },
      ArrowRight: { x: 16, y: 0 },
      ArrowUp: { x: 0, y: -16 },
      ArrowDown: { x: 0, y: 16 },
    };
    const step = steps[event.key];
    if (!step) return;

    event.preventDefault();
    setGeometry(
      resizeWindow(
        element,
        geometry,
        element.getBoundingClientRect(),
        step.x,
        step.y,
      ),
    );
  }

  const expanded = visibility === "open" && maximized;
  const offsets =
    visibility === "open" && !expanded
      ? ({
          "--window-x": `${geometry.x}px`,
          "--window-y": `${geometry.y}px`,
          "--window-width":
            geometry.width === undefined ? undefined : `${geometry.width}px`,
          "--window-height":
            geometry.height === undefined ? undefined : `${geometry.height}px`,
        } as CSSProperties)
      : undefined;
  const gestureHandlers = {
    onPointerMove: updateGesture,
    onPointerUp: endGesture,
    onPointerCancel: endGesture,
    onLostPointerCapture: endGesture,
  };
  const maximizeLabel = maximized ? "Restore window size" : "Maximize window";
  const launcherLabel =
    visibility === "minimized"
      ? "Restore gabecodez.dev window"
      : "Open gabecodez.dev window";

  return (
    <div
      className={expanded ? "desktop desktop--maximized" : "desktop"}
      style={offsets}
    >
      <main
        ref={windowRef}
        id="portfolio-window"
        className={
          expanded || geometry.height !== undefined
            ? "window window--sized"
            : "window"
        }
        aria-label="Gabe Sullivan's portfolio"
        hidden={visibility !== "open"}
      >
        <header className="window__bar">
          <span
            className="window__title"
            data-moving={moving || undefined}
            onPointerDown={(event) => startGesture(event, "move")}
            onDoubleClick={() => {
              if (!suppressDoubleClick.current) toggleMaximize();
            }}
            {...gestureHandlers}
          >
            <img
              className="window__icon pixel"
              src={logo}
              alt=""
              width={16}
              height={16}
              draggable={false}
            />
            gabecodez.dev
          </span>
          <div className="window__controls">
            <button
              ref={minimizeRef}
              type="button"
              className="window__control window__control--min"
              aria-label="Minimize window"
              title="Minimize window"
              onClick={() => hideWindow("minimized")}
            />
            <button
              type="button"
              className={
                maximized
                  ? "window__control window__control--restore"
                  : "window__control window__control--max"
              }
              aria-label={maximizeLabel}
              title={maximizeLabel}
              onClick={toggleMaximize}
            />
            <button
              type="button"
              className="window__control window__control--close"
              aria-label="Close window"
              title="Close window"
              onClick={() => hideWindow("closed")}
            >
              ×
            </button>
          </div>
        </header>
        {children}
        {!maximized && (
          <button
            type="button"
            className="window__resize"
            aria-label="Resize window with arrow keys"
            title="Resize window"
            onPointerDown={(event) => startGesture(event, "resize")}
            onKeyDown={resizeWithKeyboard}
            {...gestureHandlers}
          />
        )}
      </main>
      {visibility !== "open" && (
        <div className="taskbar">
          <button
            ref={launcherRef}
            type="button"
            className="btn"
            aria-controls="portfolio-window"
            aria-label={launcherLabel}
            onClick={() => {
              focusAfterChange.current = true;
              setVisibility("open");
            }}
          >
            <img className="pixel" src={logo} alt="" width={16} height={16} />
            {visibility === "minimized"
              ? "Restore gabecodez.dev"
              : "Open gabecodez.dev"}
          </button>
        </div>
      )}
    </div>
  );
}
