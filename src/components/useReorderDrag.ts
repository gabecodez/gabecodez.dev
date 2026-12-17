import { useRef, useState, type MouseEvent, type PointerEvent } from "react";

export function useReorderDrag<Id extends string, Target>(
  locate: (x: number, y: number) => Target | null,
  drop: (id: Id, target: Target) => void,
) {
  const gesture = useRef<{ id: Id; pointer: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef<Id | null>(null);
  const [drag, setDrag] = useState<{ id: Id; target: Target | null } | null>(null);

  function bind(id: Id) {
    return {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (!event.isPrimary || event.button !== 0) return;
        suppressClick.current = null;
        gesture.current = { id, pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        const start = gesture.current;
        if (!start || start.pointer !== event.pointerId) return;
        if (!start.moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) return;
        start.moved = true;
        setDrag({ id: start.id, target: locate(event.clientX, event.clientY) });
      },
      onPointerUp(event: PointerEvent<HTMLButtonElement>) {
        const start = gesture.current;
        if (!start || start.pointer !== event.pointerId) return;
        gesture.current = null;
        setDrag(null);
        if (!start.moved) return;
        suppressClick.current = start.id;
        const target = locate(event.clientX, event.clientY);
        if (target !== null) drop(start.id, target);
      },
      onLostPointerCapture(event: PointerEvent<HTMLButtonElement>) {
        if (gesture.current?.pointer !== event.pointerId) return;
        gesture.current = null;
        setDrag(null);
      },
      onClickCapture(event: MouseEvent<HTMLButtonElement>) {
        if (suppressClick.current !== id || event.detail === 0) return;
        suppressClick.current = null;
        event.preventDefault();
        event.stopPropagation();
      },
    };
  }

  return { drag, bind };
}
