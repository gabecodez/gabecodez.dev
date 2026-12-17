import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityDialog } from "./AccessibilityDialog";
import type { Accessibility } from "./useAccessibility";

export function PortfolioReader({ children, settings, focusOnEntry, switchView }: {
  children: ReactNode;
  settings: Accessibility;
  focusOnEntry: boolean;
  switchView: () => void;
}) {
  const [showSettings, setShowSettings] = useState(false);
  const main = useRef<HTMLElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useLayoutEffect(() => {
    if (focusOnEntry) main.current?.focus();
  }, [focusOnEntry]);

  useLayoutEffect(() => {
    if (!showSettings && restoreFocus.current) {
      restoreFocus.current = false;
      settingsButton.current?.focus();
    }
  }, [showSettings]);

  return (
    <div className="portfolio-reader" data-high-contrast={settings.highContrast} data-opaque={!settings.transparency}>
      <header className="portfolio-reader__navigation" inert={showSettings} aria-hidden={showSettings}>
        <a href="#portfolio-window" className="desktop-skip" tabIndex={0}>Skip to portfolio</a>
        <button ref={settingsButton} className="btn" type="button" aria-haspopup="dialog"
          onClick={() => { restoreFocus.current = true; setShowSettings(true); }}>
          Accessibility settings
        </button>
        <button className="btn" type="button" onClick={switchView}>Return to desktop</button>
      </header>
      <main ref={main} id="portfolio-window" className="portfolio-reader__content" aria-labelledby="intro-heading"
        tabIndex={-1} inert={showSettings} aria-hidden={showSettings}>
        {children}
      </main>
      {showSettings && <AccessibilityDialog settings={settings} onClose={() => setShowSettings(false)} switchView={switchView} />}
    </div>
  );
}
