import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { DesktopScrollArea } from "./DesktopScrollArea";
import { desktopStorage } from "./desktopStorage";

const monthFormat = new Intl.DateTimeFormat(undefined, { calendar: "gregory", month: "long", year: "numeric" });
const dateFormat = new Intl.DateTimeFormat(undefined, { calendar: "gregory", dateStyle: "full" });
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const longDayFormat = new Intl.DateTimeFormat(undefined, { weekday: "long" });
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "short", timeZone: "UTC" });
const weekdays = Array.from({ length: 7 }, (_, day) => new Date(2024, 0, day + 7));
const maxTitleLength = 120;

type CalendarEvent = { date: string; title: string; time: string };

function readEvents(raw: string | null): CalendarEvent[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((event): event is CalendarEvent =>
      event !== null && typeof event === "object" &&
      typeof event.date === "string" && /^\d{4,}-\d{2}-\d{2}$/.test(event.date) &&
      typeof event.title === "string" && event.title.length <= maxTitleLength && !!event.title.trim() &&
      typeof event.time === "string" && (!event.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(event.time)));
  } catch {
    return [];
  }
}

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${String(date.getFullYear()).padStart(4, "0")}-${month}-${day}`;
}

export function Calendar() {
  const [today, setToday] = useState(() => new Date());
  const [selected, setSelected] = useState(today);
  const [events, setEvents] = useState(() => {
    try {
      return readEvents(localStorage.getItem(desktopStorage.calendar));
    } catch {
      return [];
    }
  });
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const selectedButton = useRef<HTMLButtonElement>(null);
  const focusDay = useRef(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const year = selected.getFullYear();
  const month = selected.getMonth();
  const view = new Date(year, month, 1);
  const firstDay = 1 - view.getDay();
  const todayKey = dateKey(today);
  const selectedKey = dateKey(selected);
  const eventCounts = new Map<string, number>();
  for (const event of events) eventCounts.set(event.date, (eventCounts.get(event.date) ?? 0) + 1);
  const dayEvents = events.filter((event) => event.date === selectedKey)
    .sort((first, second) => first.time.localeCompare(second.time));

  useEffect(() => {
    let timer: number;

    function syncDate() {
      window.clearTimeout(timer);
      const now = new Date();
      setToday(now);
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(syncDate, midnight.getTime() - now.getTime());
    }

    syncDate();
    document.addEventListener("visibilitychange", syncDate);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", syncDate);
    };
  }, []);

  useEffect(() => {
    function syncEvents(event: StorageEvent) {
      if (event.storageArea === localStorage && (event.key === desktopStorage.calendar || event.key === null)) {
        setEvents(readEvents(event.newValue));
      }
    }
    window.addEventListener("storage", syncEvents);
    return () => window.removeEventListener("storage", syncEvents);
  }, []);

  useLayoutEffect(() => {
    if (!focusDay.current) return;
    focusDay.current = false;
    selectedButton.current?.focus();
  }, [selected]);

  useLayoutEffect(() => {
    if (adding) titleInput.current?.focus();
  }, [adding]);

  function selectDay(date: Date) {
    setSelected(date);
    setStatus("");
  }

  function changeMonth(offset: number) {
    const lastDay = new Date(year, month + offset + 1, 0).getDate();
    selectDay(new Date(year, month + offset, Math.min(selected.getDate(), lastDay)));
  }

  function moveDay(event: KeyboardEvent<HTMLButtonElement>, date: Date) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const offsets: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
      Home: -date.getDay(), End: 6 - date.getDay(),
    };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    focusDay.current = true;
    selectDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset));
  }

  function closeForm() {
    setAdding(false);
    setError("");
    addButton.current?.focus();
  }

  function addEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    const time = String(form.get("time") ?? "");
    if (!title) {
      setError("Enter an event name.");
      titleInput.current?.focus();
      return;
    }

    try {
      const next = [...readEvents(localStorage.getItem(desktopStorage.calendar)), { date: selectedKey, title, time }];
      localStorage.setItem(desktopStorage.calendar, JSON.stringify(next));
      setEvents(next);
      setStatus(`Event added for ${dateFormat.format(selected)}.`);
      closeForm();
    } catch {
      setError("Calendar events could not be saved. Check browser storage and try again.");
    }
  }

  return (
    <DesktopScrollArea className="window__body calendar">
      <div className="calendar__navigation">
        <button type="button" className="btn" aria-label="Previous month" onClick={() => changeMonth(-1)}>‹</button>
        <h2 id="calendar-month" aria-live="polite">{monthFormat.format(view)}</h2>
        <button type="button" className="btn" aria-label="Next month" onClick={() => changeMonth(1)}>›</button>
      </div>
      <div className="calendar__actions">
        <button className="btn" type="button" onClick={() => {
          const now = new Date();
          setToday(now);
          selectDay(now);
        }}>Today</button>
        <button className="btn" type="button" ref={addButton} aria-expanded={adding}
          onClick={() => {
            if (adding) closeForm();
            else {
              setStatus("");
              setAdding(true);
            }
          }}>Add event</button>
      </div>
      <table className="calendar__grid" aria-labelledby="calendar-month">
        <thead>
          <tr>
            {weekdays.map((day) => (
              <th key={day.getDay()} scope="col" abbr={longDayFormat.format(day)}>{dayFormat.format(day)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 6 }, (_, week) => (
            <tr key={week}>
              {weekdays.map((_, day) => {
                const date = new Date(year, month, firstDay + week * 7 + day);
                const key = dateKey(date);
                const count = eventCounts.get(key) ?? 0;
                const isSelected = key === selectedKey;
                return (
                  <td key={key} data-outside-month={date.getMonth() !== month}>
                    <button type="button" ref={isSelected ? selectedButton : undefined}
                      tabIndex={isSelected ? 0 : -1}
                      aria-label={dateFormat.format(date) + (count ? `, ${count} ${count === 1 ? "event" : "events"}` : "")}
                      aria-current={key === todayKey ? "date" : undefined}
                      aria-pressed={isSelected}
                      onKeyDown={(event) => moveDay(event, date)}
                      onClick={() => selectDay(date)}>
                      <time dateTime={key}>{date.getDate()}</time>
                      {count > 0 && <span className="calendar__event-dot" aria-hidden="true" />}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <section className="calendar__agenda" aria-labelledby="calendar-date">
        <h3 id="calendar-date">{dateFormat.format(selected)}</h3>
        {adding && (
          <form className="calendar__form" aria-labelledby="calendar-date" onSubmit={addEvent}>
            <label>
              Event name
              <input ref={titleInput} name="title" type="text" maxLength={maxTitleLength} required onChange={() => setError("")} />
            </label>
            <label>
              Time (optional)
              <input name="time" type="time" />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="calendar__actions">
              <button className="btn" type="submit">Save event</button>
              <button className="btn" type="button" onClick={closeForm}>Cancel</button>
            </div>
          </form>
        )}
        <p role="status">{status}</p>
        {dayEvents.length > 0 ? (
          <ul className="calendar__events">
            {dayEvents.map(({ title, time }, index) => (
              <li key={index}>
                {time ? <time dateTime={time}>{timeFormat.format(new Date(`2000-01-01T${time}Z`))}</time> : <span>All day</span>}
                <span>{title}</span>
              </li>
            ))}
          </ul>
        ) : <p>No events</p>}
      </section>
    </DesktopScrollArea>
  );
}
