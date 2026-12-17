import { useEffect, useState } from "react";
import { desktopStorage } from "./desktopStorage";

const defaults = {
  reduceMotion: false,
  disableRipples: false,
  reduceTransparency: false,
  highContrast: false,
  systemCursor: false,
  readingView: false,
};

export type AccessibilityPreferences = typeof defaults;

function readPreferences() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(desktopStorage.accessibility) ?? "null");
    if (saved && typeof saved === "object") {
      const result = { ...defaults };
      for (const key of Object.keys(defaults) as (keyof AccessibilityPreferences)[]) {
        result[key] = (saved as Record<string, unknown>)[key] === true;
      }
      return result;
    }
  } catch {
    // The browser may not allow saving preferences.
  }
  return defaults;
}

const queries = {
  reduceMotion: "(prefers-reduced-motion: reduce)",
  reduceTransparency: "(prefers-reduced-transparency: reduce)",
  highContrast: "(prefers-contrast: more), (forced-colors: active)",
  systemCursor: "(forced-colors: active)",
} as const;

function readSystem() {
  return {
    reduceMotion: matchMedia(queries.reduceMotion).matches,
    reduceTransparency: matchMedia(queries.reduceTransparency).matches,
    highContrast: matchMedia(queries.highContrast).matches,
    systemCursor: matchMedia(queries.systemCursor).matches,
  };
}

export function useAccessibility() {
  const [preferences, setPreferences] = useState(readPreferences);
  const [system, setSystem] = useState(readSystem);
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    const media = Object.values(queries).map((query) => matchMedia(query));
    const changed = () => setSystem(readSystem());
    for (const query of media) query.addEventListener("change", changed);
    return () => {
      for (const query of media) query.removeEventListener("change", changed);
    };
  }, []);

  function setPreference(key: keyof AccessibilityPreferences, value: boolean) {
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    try {
      localStorage.setItem(desktopStorage.accessibility, JSON.stringify(next));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }

  const reduceMotion = preferences.reduceMotion || system.reduceMotion;
  const highContrast = preferences.highContrast || system.highContrast;
  return {
    preferences, system, setPreference, saved,
    motion: !reduceMotion,
    ripples: !reduceMotion && !preferences.disableRipples && !highContrast,
    transparency: !highContrast && !preferences.reduceTransparency && !system.reduceTransparency,
    highContrast,
    systemCursor: preferences.systemCursor || system.systemCursor,
  };
}

export type Accessibility = ReturnType<typeof useAccessibility>;
