import { useEffect, useState } from "react";

import { desktopStorage } from "./desktopStorage";

export function Notes() {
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
      <div className="window__body notes">
        <textarea
          aria-label="Notes"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Write a note…"
          spellCheck
        />
      </div>
      <footer className="statusbar">
        <span className="statusbar__cell">{saved ? "Saved in this browser" : "Browser storage unavailable"}</span>
      </footer>
    </>
  );
}
