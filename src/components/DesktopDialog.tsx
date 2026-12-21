import { useLayoutEffect, useRef, type ReactNode } from "react";
import { DesktopScrollArea } from "./DesktopScrollArea";

export function DesktopDialog({ titleId, title, describedBy, alert = false, onClose, children }: {
  titleId: string;
  title: string;
  describedBy?: string;
  alert?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const target = panel.current?.querySelector<HTMLElement>("[data-initial-focus]") ?? heading.current;
    target?.focus();
  }, []);

  useLayoutEffect(() => {
    const dialog = panel.current;
    if (!dialog) return;

    function handleKeys(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "Tab") {
        const candidates = dialog?.querySelectorAll<HTMLElement>(
          "button, input, select, summary, a[href], [tabindex]",
        );
        const stops = Array.from(candidates ?? []).filter((element) =>
          element.tabIndex >= 0 && !element.matches(":disabled") && element.getClientRects().length > 0,
        );
        const first = stops[0];
        const last = stops.at(-1);
        const focused = document.activeElement;
        if (!dialog?.contains(focused)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        } else if (event.shiftKey && (focused === first || focused === heading.current)) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && focused === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeys);
    return () => document.removeEventListener("keydown", handleKeys);
  }, [onClose]);

  return (
    <div className="desktop__modal">
      <div
        ref={panel}
        className="desktop-dialog"
        role={alert ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
      >
        <DesktopScrollArea>
          <h2 ref={heading} tabIndex={-1} className="desktop-dialog__title" id={titleId}>{title}</h2>
          {children}
        </DesktopScrollArea>
      </div>
    </div>
  );
}
