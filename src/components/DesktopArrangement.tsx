import { useState } from "react";

export type DesktopItem<Id extends string> = {
  id: Id;
  name: string;
  kind: "window" | "shortcut" | "taskbar";
};

const directions = [
  { x: -1, y: 0, move: "Move left", resize: "Narrower" },
  { x: 1, y: 0, move: "Move right", resize: "Wider" },
  { x: 0, y: -1, move: "Move up", resize: "Shorter" },
  { x: 0, y: 1, move: "Move down", resize: "Taller" },
];

export function DesktopArrangement<Id extends string>({ items, onAdjust }: {
  items: DesktopItem<Id>[];
  onAdjust: (item: DesktopItem<Id>, x: number, y: number, resize: boolean) => string;
}) {
  const [selection, setSelection] = useState("");
  const [result, setResult] = useState("");
  const valueFor = (item: DesktopItem<Id>) => `${item.kind}:${item.id}`;
  const item = items.find((candidate) => valueFor(candidate) === selection) ?? items[0];
  if (!item) return null;

  function adjust(x: number, y: number, resize: boolean) {
    if (item) setResult(onAdjust(item, x, y, resize));
  }

  return (
    <details className="accessibility-arrange">
      <summary>Arrange without dragging</summary>
      <label className="accessibility-arrange__picker">
        Desktop item
        <select value={valueFor(item)} onChange={(event) => {
          setSelection(event.target.value);
          setResult("");
        }}>
          {items.map((candidate) => (
            <option key={valueFor(candidate)} value={valueFor(candidate)}>
              {candidate.name} ({candidate.kind === "taskbar" ? "taskbar button" : candidate.kind})
            </option>
          ))}
        </select>
      </label>
      <div className="accessibility-arrange__actions" role="group" aria-label="Move desktop item">
        {directions.filter(({ y }) => item.kind !== "taskbar" || y === 0).map(({ x, y, move }) => (
          <button type="button" className="btn" key={move} onClick={() => adjust(x, y, false)}>{move}</button>
        ))}
      </div>
      {item.kind === "window" && (
        <div className="accessibility-arrange__actions" role="group" aria-label="Resize window">
          {directions.map(({ x, y, resize }) => (
            <button type="button" className="btn" key={resize} onClick={() => adjust(x, y, true)}>{resize}</button>
          ))}
        </div>
      )}
      <p role="status">{result}</p>
    </details>
  );
}
