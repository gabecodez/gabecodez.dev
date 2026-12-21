import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";

export type DesktopContextAction = { label: string; run: () => void };

export function DesktopContextMenu({ x, y, label, actions, onDismiss }: {
  x: number;
  y: number;
  label: string;
  actions: DesktopContextAction[];
  onDismiss: (restoreFocus: boolean) => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    function position() {
      if (!menu) return;
      const margin = 4;
      menu.style.left = `${Math.max(margin, Math.min(x, window.innerWidth - menu.offsetWidth - margin))}px`;
      menu.style.top = `${Math.max(margin, Math.min(y, window.innerHeight - menu.offsetHeight - margin))}px`;
    }
    position();
    menu.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [x, y, label]);

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) dismiss.current(false);
    }
    function blur() {
      dismiss.current(false);
    }
    document.addEventListener("pointerdown", outside);
    window.addEventListener("blur", blur);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("blur", blur);
    };
  }, []);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      onDismiss(true);
      return;
    }
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const last = buttons.length - 1;
    const next = event.key === "ArrowDown" ? (index + 1) % buttons.length
      : event.key === "ArrowUp" ? (index <= 0 ? last : index - 1)
      : event.key === "Home" ? 0 : event.key === "End" ? last : undefined;
    if (next === undefined) return;
    event.preventDefault();
    buttons[next]?.focus();
  }

  return (
    <div className="desktop-context-menu" ref={menuRef} aria-label={label} role="menu"
      onKeyDown={navigate} onContextMenu={(event) => event.preventDefault()}>
      {actions.map(({ label, run }) => (
        <button type="button" role="menuitem" tabIndex={-1} key={label} onClick={() => {
          onDismiss(true);
          run();
        }}>{label}</button>
      ))}
    </div>
  );
}
