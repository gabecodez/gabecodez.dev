import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import logo from "../logo.svg";

type Mode = "normal" | "maximized";
type Position = { x: number; y: number };
type Drag = { id: number; pointer: Position; origin: Position };

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function keepInReach(window: HTMLElement, position: Position): Position {
  const { clientWidth, clientHeight } = document.documentElement;
  const top = window.offsetTop;
  const left = window.offsetLeft;
  const titleHeight = window.firstElementChild?.clientHeight ?? 0;

  return {
    x: clamp(position.x, -left, clientWidth - left - window.offsetWidth),
    y: clamp(
      position.y,
      -top,
      Math.max(0, clientHeight - top - titleHeight - 8),
    ),
  };
}

export function DesktopWindow({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>("normal");
  const [minimized, setMinimized] = useState(false);
  const [position, setPosition] = useState<Position>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const windowRef = useRef<HTMLElement>(null);
  const minimizeRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<HTMLButtonElement>(null);
  const focusAfterChange = useRef(false);
  const drag = useRef<Drag | null>(null);
  const titleMoved = useRef(false);
  const savedScroll = useRef(0);

  useLayoutEffect(() => {
    if (focusAfterChange.current) {
      focusAfterChange.current = false;
      if (minimized) {
        restoreRef.current?.focus({ preventScroll: true });
      } else {
        minimizeRef.current?.focus({ preventScroll: true });
        window.scrollTo(0, savedScroll.current);
      }
    }

    if (minimized || mode === "maximized") return;
    const element = windowRef.current;
    if (!element) return;

    const fitWindow = () => {
      setPosition((current) => {
        const next = keepInReach(element, current);
        return next.x === current.x && next.y === current.y ? current : next;
      });
    };

    fitWindow();
    window.addEventListener("resize", fitWindow);
    return () => window.removeEventListener("resize", fitWindow);
  }, [minimized, mode]);

  function toggleMaximize() {
    setMode((current) => (current === "normal" ? "maximized" : "normal"));
    window.scrollTo(0, 0);
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    titleMoved.current = false;
    if (mode !== "normal") return;
    drag.current = {
      id: event.pointerId,
      pointer: { x: event.clientX, y: event.clientY },
      origin: position,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    const element = windowRef.current;
    if (!start || start.id !== event.pointerId || !element) return;

    const dx = event.clientX - start.pointer.x;
    const dy = event.clientY - start.pointer.y;
    if (!titleMoved.current && Math.hypot(dx, dy) < 3) return;

    titleMoved.current = true;
    setDragging(true);
    setPosition(
      keepInReach(element, {
        x: start.origin.x + dx,
        y: start.origin.y + dy,
      }),
    );
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
  }

  const maximized = mode === "maximized";
  const offsets =
    !minimized && !maximized
      ? ({
          "--window-x": `${position.x}px`,
          "--window-y": `${position.y}px`,
        } as CSSProperties)
      : undefined;

  return (
    <div
      className={
        maximized && !minimized ? "desktop desktop--maximized" : "desktop"
      }
      style={offsets}
    >
      <main
        ref={windowRef}
        id="portfolio-window"
        className="window"
        aria-label="Gabe Sullivan's portfolio"
        hidden={minimized}
      >
        <header className="window__bar">
          <div
            className="window__title"
            data-dragging={dragging || undefined}
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            onDoubleClick={() => {
              if (!titleMoved.current) toggleMaximize();
            }}
          >
            <img
              className="window__icon pixel"
              src={logo}
              alt=""
              width={20}
              height={20}
              draggable={false}
            />
            <span>gabecodez.dev</span>
          </div>
          <div className="window__controls">
            <button
              ref={minimizeRef}
              type="button"
              className="window__control window__control--min"
              aria-label="Minimize window"
              title="Minimize window"
              onClick={() => {
                savedScroll.current = window.scrollY;
                focusAfterChange.current = true;
                setMinimized(true);
              }}
            />
            <button
              type="button"
              className={
                maximized
                  ? "window__control window__control--restore"
                  : "window__control window__control--max"
              }
              aria-label={maximized ? "Restore window size" : "Maximize window"}
              title={maximized ? "Restore window size" : "Maximize window"}
              onClick={toggleMaximize}
            />
          </div>
        </header>
        {children}
      </main>
      {minimized && (
        <div className="taskbar">
          <button
            ref={restoreRef}
            type="button"
            className="btn taskbar__button"
            aria-controls="portfolio-window"
            aria-label="Restore gabecodez.dev window"
            onClick={() => {
              focusAfterChange.current = true;
              setMinimized(false);
            }}
          >
            <img className="pixel" src={logo} alt="" width={20} height={20} />
            gabecodez.dev
          </button>
        </div>
      )}
    </div>
  );
}
