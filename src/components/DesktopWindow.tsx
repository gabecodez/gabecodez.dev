import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react";

type Position = { x: number; y: number };
type Geometry = Position & { width?: number; height?: number };
const resizeEdges = ["n", "e", "s", "w", "nw", "ne", "sw", "se"] as const;
type ResizeEdge = (typeof resizeEdges)[number];

function resizeAxis(edge: ResizeEdge) {
  if (edge.length === 1) return edge === "e" || edge === "w" ? "horizontal" : "vertical";
  return edge === "nw" || edge === "se" ? "diagonal" : "reverse";
}

type Gesture = {
  id: number;
  edge: ResizeEdge | null;
  pointer: Position;
  bounds: DOMRect;
  moved: boolean;
};

export type WindowArrangement = {
  adjust: (dx: number, dy: number, resize: boolean) => string;
  revealIfNeeded: () => boolean;
};

type DesktopWindowProps = {
  arrangementRef?: Ref<WindowArrangement>;
  id: string;
  title: string;
  icon: ReactNode;
  active: boolean;
  hidden?: boolean;
  layer: number;
  initialPosition: Position;
  onActivate: () => void;
  onMinimize: () => void;
  onClose: () => void;
  children: ReactNode;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function DesktopWindow({
  arrangementRef,
  id,
  title,
  icon,
  active,
  hidden,
  layer,
  initialPosition,
  onActivate,
  onMinimize,
  onClose,
  children,
}: DesktopWindowProps) {
  const [geometry, setGeometry] = useState<Geometry>(initialPosition);
  const [maximized, setMaximized] = useState(false);
  const [moving, setMoving] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLSpanElement>(null);
  const positioned = useRef(false);
  const gesture = useRef<Gesture | null>(null);
  const suppressDoubleClick = useRef(false);

  useLayoutEffect(() => {
    const element = ref.current;
    const area = element?.parentElement;
    if (!element || !area || hidden || maximized) return;

    const fit = () => {
      if (positioned.current || !element.offsetWidth) return;
      const maxX = Math.max(0, (area.clientWidth - element.offsetWidth) / 2);
      const maxY = Math.max(0, (area.clientHeight - element.offsetHeight) / 2);
      setGeometry((current) => {
        const x = clamp(current.x, -maxX, maxX);
        const y = clamp(current.y, -maxY, maxY);
        return x === current.x && y === current.y ? current : { ...current, x, y };
      });
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(area);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hidden, maximized]);

  function updateGeometry(bounds: DOMRect, dx: number, dy: number, edge: ResizeEdge | null) {
    const area = ref.current?.parentElement?.getBoundingClientRect();
    if (!area) return;

    let { left, top, right, bottom } = bounds;
    positioned.current = true;
    if (edge) {
      const minWidth = Math.min(area.width, 300);
      const minHeight = Math.min(area.height, 240);
      if (edge.includes("w")) left = right - clamp(bounds.width - dx, minWidth, area.width);
      if (edge.includes("e")) right = left + clamp(bounds.width + dx, minWidth, area.width);
      if (edge.includes("n")) top = bottom - clamp(bounds.height - dy, minHeight, area.height);
      if (edge.includes("s")) bottom = top + clamp(bounds.height + dy, minHeight, area.height);
    } else {
      left += dx;
      right += dx;
      top += dy;
      bottom += dy;
    }
    const width = right - left;
    const height = bottom - top;

    setGeometry((current) => ({
      x: left - area.left - (area.width - width) / 2,
      y: top - area.top - (area.height - height) / 2,
      width: edge?.match(/[ew]/) ? width : current.width,
      height: edge?.match(/[ns]/) ? height : current.height,
    }));
    return { left: left - area.left, top: top - area.top, width, height };
  }

  function adjust(dx: number, dy: number, resize: boolean) {
    const element = ref.current;
    if (!element || hidden || maximized || matchMedia("(max-width: 720px)").matches) {
      return "Move and resize are available for restored windows on larger screens.";
    }
    const bounds = updateGeometry(element.getBoundingClientRect(), dx, dy, resize ? "se" : null);
    if (!bounds) return "Window position is unavailable.";
    return resize
      ? `${title}: ${Math.round(bounds.width)} pixels wide and ${Math.round(bounds.height)} pixels tall.`
      : `${title}: ${Math.round(bounds.left)} pixels from the left and ${Math.round(bounds.top)} from the top.`;
  }

  function revealIfNeeded() {
    if (hidden || maximized || matchMedia("(max-width: 720px)").matches) return false;
    const workspace = ref.current?.closest(".desktop__workspace")?.getBoundingClientRect();
    const bounds = titleRef.current?.getBoundingClientRect();
    if (!workspace || !bounds?.width || !bounds.height) return false;

    const width = Math.min(workspace.right, bounds.right) - Math.max(workspace.left, bounds.left);
    const height = Math.min(workspace.bottom, bounds.bottom) - Math.max(workspace.top, bounds.top);
    if (width >= Math.min(32, bounds.width) && height >= Math.min(12, bounds.height)) return false;

    positioned.current = true;
    setGeometry((current) => ({ ...current, x: 0, y: 0 }));
    return true;
  }

  useImperativeHandle(arrangementRef, () => ({ adjust, revealIfNeeded }));

  function startGesture(event: PointerEvent<HTMLElement>, edge: ResizeEdge | null) {
    const element = ref.current;
    if (!element || gesture.current || !event.isPrimary || event.button !== 0) return;
    suppressDoubleClick.current = false;
    if (maximized || matchMedia("(max-width: 720px)").matches) return;

    gesture.current = {
      id: event.pointerId,
      edge,
      pointer: { x: event.clientX, y: event.clientY },
      bounds: element.getBoundingClientRect(),
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function updateGesture(event: PointerEvent<HTMLElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.pointer.x;
    const dy = event.clientY - start.pointer.y;
    if (!start.moved && Math.hypot(dx, dy) < 3) return;

    start.moved = true;
    suppressDoubleClick.current = true;
    if (!start.edge) setMoving(true);
    updateGeometry(start.bounds, dx, dy, start.edge);
  }

  function endGesture(event: PointerEvent<HTMLElement>) {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = null;
    setMoving(false);
  }

  function adjustWithKeyboard(event: KeyboardEvent<HTMLElement>, resize: boolean) {
    const steps: Record<string, Position> = {
      ArrowLeft: { x: -16, y: 0 },
      ArrowRight: { x: 16, y: 0 },
      ArrowUp: { x: 0, y: -16 },
      ArrowDown: { x: 0, y: 16 },
    };
    const step = steps[event.key];
    if (!step || maximized || matchMedia("(max-width: 720px)").matches) return;
    event.preventDefault();
    adjust(step.x, step.y, resize);
  }

  const style = {
    zIndex: layer,
    "--window-x": `${geometry.x}px`,
    "--window-y": `${geometry.y}px`,
    "--window-width": geometry.width === undefined ? undefined : `${geometry.width}px`,
    "--window-height": geometry.height === undefined ? undefined : `${geometry.height}px`,
  } as CSSProperties;
  const gestureHandlers = {
    onPointerMove: updateGesture,
    onPointerUp: endGesture,
    onPointerCancel: endGesture,
    onLostPointerCapture: endGesture,
  };
  const maximizeLabel = maximized ? "Restore window size" : "Maximize window";

  const WindowElement = id === "portfolio" ? "main" : "section";

  return (
    <WindowElement
      ref={ref}
      id={`${id}-window`}
      className={`window window--${id}`}
      aria-labelledby={`${id}-title`}
      aria-keyshortcuts={maximized ? undefined : "Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown"}
      data-active={active}
      data-maximized={maximized}
      hidden={hidden}
      tabIndex={-1}
      style={style}
      onPointerDown={onActivate}
      onFocusCapture={onActivate}
      onKeyDown={(event) => {
        if (event.altKey && !event.defaultPrevented) adjustWithKeyboard(event, false);
      }}
    >
      <header className="window__bar">
        <canvas className="window__glass pixel" aria-hidden="true" />
        <span
          ref={titleRef}
          id={`${id}-title`}
          className="window__title"
          data-moving={moving || undefined}
          onPointerDown={(event) => startGesture(event, null)}
          onDoubleClick={() => {
            if (!suppressDoubleClick.current && !matchMedia("(max-width: 720px)").matches) {
              setMaximized((current) => !current);
            }
          }}
          {...gestureHandlers}
        >
          {icon}
          {title}
        </span>
        <div className="window__controls">
          <button
            type="button"
            className="window__control window__control--min"
            aria-label="Minimize window"
            aria-describedby={`${id}-title`}
            title="Minimize window"
            onClick={onMinimize}
          />
          <button
            type="button"
            className={`window__control window__control--${maximized ? "restore" : "max"}`}
            aria-label={maximizeLabel}
            aria-describedby={`${id}-title`}
            title={maximizeLabel}
            onClick={() => setMaximized((current) => !current)}
          />
          <button
            type="button"
            className="window__control window__control--close"
            aria-label="Close window"
            aria-describedby={`${id}-title`}
            title="Close window"
            onClick={onClose}
          >
            ×
          </button>
        </div>
      </header>
      {children}
      {!maximized && resizeEdges.map((edge) => {
        const props = {
          className: "window__resize",
          "data-resize-edge": edge,
          "data-resize-axis": resizeAxis(edge),
          onPointerDown: (event: PointerEvent<HTMLElement>) => startGesture(event, edge),
          ...gestureHandlers,
        };
        return edge === "se" ? (
          <button
            key={edge}
            type="button"
            aria-label="Resize window with arrow keys"
            title="Resize window"
            onKeyDown={(event) => adjustWithKeyboard(event, true)}
            {...props}
          />
        ) : <span key={edge} aria-hidden="true" {...props} />;
      })}
    </WindowElement>
  );
}
