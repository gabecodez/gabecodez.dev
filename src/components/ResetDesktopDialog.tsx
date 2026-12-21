import { useState } from "react";
import { DesktopDialog } from "./DesktopDialog";
import { clearDesktopStorage } from "./desktopStorage";

export function ResetDesktopDialog({ onCancel, onReset }: {
  onCancel: () => void;
  onReset: () => void;
}) {
  const [error, setError] = useState(false);

  function reset() {
    try {
      clearDesktopStorage();
    } catch {
      setError(true);
      return;
    }
    onReset();
  }

  return (
    <DesktopDialog
      titleId="reset-desktop-title"
      title="Reset desktop?"
      describedBy="reset-desktop-description"
      alert
      onClose={onCancel}
    >
      <div className="desktop-dialog__body">
        <p id="reset-desktop-description">
          This restores the default desktop and accessibility settings. It also deletes calendar events, notes, and pets saved in this browser.
        </p>
        {error && <p role="alert">The browser blocked access to saved desktop data. Try again.</p>}
        <div className="desktop-dialog__actions">
          <button className="btn" type="button" data-initial-focus onClick={onCancel}>Cancel</button>
          <button className="btn reset-dialog__confirm" type="button" onClick={reset}>Reset desktop</button>
        </div>
      </div>
    </DesktopDialog>
  );
}
