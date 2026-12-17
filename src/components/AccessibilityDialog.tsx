import type { ReactNode } from "react";
import { DesktopDialog } from "./DesktopDialog";
import type { Accessibility, AccessibilityPreferences } from "./useAccessibility";

const controls = [
  { key: "reduceMotion", label: "Reduce motion", detail: "Stops decorative animation, including roaming pets and cursor poses." },
  { key: "disableRipples", label: "Disable wallpaper ripples", detail: "Keeps the wallpaper still, including on click." },
  { key: "reduceTransparency", label: "Reduce transparency", detail: "Uses opaque window headers and dialogs." },
  { key: "highContrast", label: "Increase contrast", detail: "Uses solid backgrounds and stronger borders and focus indicators." },
  { key: "systemCursor", label: "Use system cursor", detail: "Uses the pointer and size configured on your device." },
] as const satisfies ReadonlyArray<{
  key: keyof AccessibilityPreferences;
  label: string;
  detail: string;
}>;

export function AccessibilityDialog({ settings, onClose, switchView, children }: {
  settings: Accessibility;
  onClose: () => void;
  switchView: () => void;
  children?: ReactNode;
}) {
  return (
    <DesktopDialog titleId="accessibility-title" title="Accessibility settings" onClose={onClose}>
      <div className="desktop-dialog__body accessibility-dialog">
        <fieldset className="accessibility-dialog__options">
          <legend>Display and interaction</legend>
          {controls.map(({ key, label, detail }) => {
            const setBySystem = key !== "disableRipples" && settings.system[key];
            return (
              <label key={key} className="accessibility-option">
                <input
                  type="checkbox"
                  checked={settings.preferences[key] || setBySystem}
                  disabled={setBySystem}
                  onChange={(event) => settings.setPreference(key, event.target.checked)}
                  aria-labelledby={`setting-${key}`}
                  aria-describedby={`setting-${key}-description`}
                />
                <span>
                  <strong id={`setting-${key}`}>{label}</strong>
                  <span id={`setting-${key}-description`}>
                    {detail}{setBySystem ? " Enabled by your device." : ""}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
        {children}
        {!settings.saved && <p role="status">Browser storage is unavailable. Changes apply for this visit.</p>}
        <div className="desktop-dialog__actions">
          <button className="btn" type="button" onClick={switchView}>
            {settings.preferences.readingView ? "Return to desktop" : "Open plain portfolio"}
          </button>
          <button className="btn" type="button" onClick={onClose}>Done</button>
        </div>
      </div>
    </DesktopDialog>
  );
}
