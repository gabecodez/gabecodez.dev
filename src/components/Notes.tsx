import { useEffect, useId, useRef, useState } from "react";

import { DesktopScrollbar, DesktopScrollArea } from "./DesktopScrollArea";
import { desktopStorage } from "./desktopStorage";

export function Notes() {
  const editor = useRef<HTMLTextAreaElement>(null);
  const editorId = useId();
  const [note, setNote] = useState(() => {
    try {
      return localStorage.getItem(desktopStorage.notes) ?? "";
    } catch {
      return "";
    }
  });
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    try {
      localStorage.setItem(desktopStorage.notes, note);
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [note]);

  return (
    <>
      <DesktopScrollArea className="window__body notes">
        <div className="notes__editor">
          <textarea ref={editor} id={editorId} className="desktop-scroll-viewport"
            aria-label="Notes"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Write a note…"
            spellCheck
          />
          <DesktopScrollbar viewport={editor} controls={editorId} />
        </div>
      </DesktopScrollArea>
      <footer className="statusbar">
        <span className="statusbar__cell">{saved ? "Saved in this browser" : "Browser storage unavailable"}</span>
      </footer>
    </>
  );
}
