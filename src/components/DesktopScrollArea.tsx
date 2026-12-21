import { useId, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type KeyboardEvent, type PointerEvent, type RefObject } from "react";

export function DesktopScrollbar({ viewport, controls }: {
  viewport: RefObject<HTMLElement | null>;
  controls: string;
}) {
  const [metrics, setMetrics] = useState({ height: 0, total: 0, top: 0 });
  const offset = useRef(0);
  const range = Math.max(0, metrics.total - metrics.height);
  const thumb = Math.min(metrics.height, Math.max(22, metrics.height * metrics.height / (metrics.total || 1)));
  const travel = metrics.height - thumb;
  const position = range ? Math.max(0, Math.min(1, metrics.top / range)) * travel : 0;

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    let frame = 0;
    const measure = () => {
      const next = { height: element.clientHeight, total: element.scrollHeight, top: element.scrollTop };
      setMetrics((previous) => previous.height === next.height && previous.total === next.total && previous.top === next.top
        ? previous : next);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    const contents = new MutationObserver(schedule);
    contents.observe(element, { subtree: true, childList: true, characterData: true, attributes: true });
    element.addEventListener("scroll", schedule, { passive: true });
    element.addEventListener("input", schedule);
    element.addEventListener("load", schedule, true);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      contents.disconnect();
      element.removeEventListener("scroll", schedule);
      element.removeEventListener("input", schedule);
      element.removeEventListener("load", schedule, true);
    };
  }, [viewport]);

  function move(event: PointerEvent<HTMLDivElement>) {
    const element = viewport.current;
    if (!element || !travel || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const y = event.clientY - event.currentTarget.getBoundingClientRect().top;
    element.scrollTop = (y - offset.current) / travel * range;
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    const y = event.clientY - event.currentTarget.getBoundingClientRect().top;
    offset.current = y >= position && y <= position + thumb ? y - position : thumb / 2;
    event.currentTarget.setPointerCapture(event.pointerId);
    move(event);
  }

  function keyScroll(event: KeyboardEvent<HTMLDivElement>) {
    const element = viewport.current;
    if (!element || event.altKey || event.ctrlKey || event.metaKey) return;
    const positions: Record<string, number> = {
      ArrowUp: element.scrollTop - 32, ArrowDown: element.scrollTop + 32,
      PageUp: element.scrollTop - metrics.height, PageDown: element.scrollTop + metrics.height,
      Home: 0, End: element.scrollHeight,
    };
    const next = positions[event.key];
    if (next === undefined) return;
    event.preventDefault();
    element.scrollTop = next;
  }

  if (!range || !travel) return null;
  return (
    <div className="desktop-scrollbar" role="scrollbar" aria-label="Scroll vertically" aria-controls={controls}
      aria-valuemin={0} aria-valuemax={range} aria-valuenow={Math.max(0, Math.min(range, Math.round(metrics.top)))}
      tabIndex={0} onPointerDown={start} onPointerMove={move} onKeyDown={keyScroll}
      onWheel={(event) => {
        const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? metrics.height : 1;
        if (viewport.current && !event.ctrlKey) viewport.current.scrollTop += event.deltaY * scale;
      }}>
      <span className="desktop-scrollbar__thumb" aria-hidden="true" style={{ height: thumb, top: position }} />
    </div>
  );
}

export function DesktopScrollArea({ id, className, children, ...props }: ComponentPropsWithoutRef<"div">) {
  const viewport = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const controls = id ?? generatedId;
  return (
    <div className="desktop-scroll-area">
      <div {...props} id={controls} ref={viewport} className={`desktop-scroll-viewport ${className ?? ""}`}>{children}</div>
      <DesktopScrollbar viewport={viewport} controls={controls} />
    </div>
  );
}
