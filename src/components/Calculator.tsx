import { DesktopScrollArea } from "./DesktopScrollArea";
import { useReducer, type KeyboardEvent } from "react";

type Operator = "+" | "−" | "×" | "÷";

type Calculation = {
  entry: string;
  total: number | null;
  operator: Operator | null;
  replaceEntry: boolean;
};

const initial: Calculation = {
  entry: "0",
  total: null,
  operator: null,
  replaceEntry: true,
};

const operators = new Set<string>(["+", "−", "×", "÷"]);
const keys = [
  { value: "C", label: "Clear" },
  { value: "±", label: "Change sign" },
  { value: "%", label: "Percentage" },
  { value: "÷", label: "Divide" },
  { value: "7" }, { value: "8" }, { value: "9" }, { value: "×", label: "Multiply" },
  { value: "4" }, { value: "5" }, { value: "6" }, { value: "−", label: "Subtract" },
  { value: "1" }, { value: "2" }, { value: "3" }, { value: "+", label: "Add" },
  { value: "0" }, { value: "." }, { value: "=", label: "Equals" },
];
const keyboardKeys: Record<string, string> = {
  Enter: "=",
  Escape: "C",
  Delete: "C",
  "-": "−",
  "*": "×",
  "/": "÷",
};

function calculate(left: number, right: number, operator: Operator) {
  switch (operator) {
    case "+": return left + right;
    case "−": return left - right;
    case "×": return left * right;
    case "÷": return left / right;
  }
}

function formatNumber(value: number) {
  return String(Number(value.toPrecision(12)));
}

function pressKey(state: Calculation, key: string): Calculation {
  if (key === "C") return initial;
  if (state.entry === "Error") return /^[0-9.]$/.test(key) ? pressKey(initial, key) : state;
  const { entry, total, operator, replaceEntry } = state;

  if (/^[0-9.]$/.test(key)) {
    const current = replaceEntry ? "0" : entry;
    if (current.length >= 13 || (key === "." && current.includes("."))) return state;
    const next = /^-?0$/.test(current) && key !== "." ? current.slice(0, -1) + key : current + key;
    return { ...state, entry: next, replaceEntry: false };
  }

  if (key === "Backspace") {
    if (replaceEntry) return state;
    const next = entry.slice(0, -1);
    return { ...state, entry: next === "" || next === "-" ? "0" : next };
  }

  if (key === "±" || key === "%") {
    if (key === "±") {
      const current = operator && replaceEntry ? "0" : entry;
      const next = current.startsWith("-") ? current.slice(1) : "-" + current;
      return { ...state, entry: next, replaceEntry: false };
    }
    if (operator && replaceEntry) return state;
    return { ...state, entry: formatNumber(Number(entry) / 100), replaceEntry: !operator };
  }

  if (key === "=" && (operator === null || replaceEntry)) return state;
  const current = Number(entry);
  const result = total !== null && operator && !replaceEntry
    ? calculate(total, current, operator)
    : current;
  if (!Number.isFinite(result)) return { ...initial, entry: "Error" };
  const pending = key === "=" ? null : key as Operator;
  return {
    entry: formatNumber(result),
    total: pending ? result : null,
    operator: pending,
    replaceEntry: true,
  };
}

export function Calculator() {
  const [state, dispatch] = useReducer(pressKey, initial);

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Enter" && event.target instanceof HTMLButtonElement) return;
    const key = keyboardKeys[event.key] ?? event.key;
    if (/^[0-9.=C%]$/.test(key) || operators.has(key) || key === "Backspace") {
      event.preventDefault();
      dispatch(key);
    }
  }

  return (
    <DesktopScrollArea className="window__body calculator" id="calculator-keypad" tabIndex={0} onKeyDown={handleKey} aria-label="Calculator keypad">
      <div className="calculator__display">
        <span className="calculator__operation" aria-hidden="true">
          {state.total !== null && `${formatNumber(state.total)} ${state.operator}`}
        </span>
        <output aria-label="Calculator display">{state.entry}</output>
      </div>
      <div className="calculator__keys">
        {keys.map(({ value, label }) => (
          <button
            className="btn"
            data-key={value}
            type="button"
            key={value}
            aria-label={label}
            onClick={() => dispatch(value)}
          >
            {value}
          </button>
        ))}
      </div>
    </DesktopScrollArea>
  );
}
