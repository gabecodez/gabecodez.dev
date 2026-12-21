import { DesktopScrollArea } from "./DesktopScrollArea";
import { useEffect, useState } from "react";

const monthFormat = new Intl.DateTimeFormat(undefined, { calendar: "gregory", month: "long", year: "numeric" });
const dateFormat = new Intl.DateTimeFormat(undefined, { calendar: "gregory", dateStyle: "full" });
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const longDayFormat = new Intl.DateTimeFormat(undefined, { weekday: "long" });
const weekdays = Array.from({ length: 7 }, (_, day) => new Date(2024, 0, day + 7));

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function Calendar() {
  const [today, setToday] = useState(() => new Date());
  const [view, setView] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const year = view.getFullYear();
  const month = view.getMonth();
  const firstDay = 1 - view.getDay();
  const todayKey = dateKey(today);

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

  function changeMonth(offset: number) {
    setView((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  }

  return (
    <DesktopScrollArea className="window__body calendar">
      <div className="calendar__navigation">
        <button type="button" className="btn" aria-label="Previous month" onClick={() => changeMonth(-1)}>‹</button>
        <h2 id="calendar-month" aria-live="polite">{monthFormat.format(view)}</h2>
        <button type="button" className="btn" aria-label="Next month" onClick={() => changeMonth(1)}>›</button>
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
                return (
                  <td key={key} data-outside-month={date.getMonth() !== month}>
                    <time dateTime={key} aria-label={dateFormat.format(date)} aria-current={key === todayKey ? "date" : undefined}>
                      {date.getDate()}
                    </time>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn calendar__today" type="button" onClick={() => {
        const now = new Date();
        setToday(now);
        setView(new Date(now.getFullYear(), now.getMonth(), 1));
      }}>
        Today
      </button>
    </DesktopScrollArea>
  );
}
