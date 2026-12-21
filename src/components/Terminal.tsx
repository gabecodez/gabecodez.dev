import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { DesktopScrollArea } from "./DesktopScrollArea";

const files = {
  "readme.txt": "This is the gabecodez.dev desktop terminal. Type apps to see what you can launch.",
  "arcade.txt": "Run open arcade to play Signal Catch. Catch falling signals in the matching lane.",
};
const maxHistory = 80;

export function Terminal({ apps, onOpen }: {
  apps: Record<string, { name: string }>;
  onOpen: (id: string) => void;
}) {
  const log = useRef<HTMLDivElement>(null);
  const [entries, setEntries] = useState<{ command: string; output: string }[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [line, setLine] = useState("");

  useLayoutEffect(() => {
    const viewport = log.current?.parentElement;
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
  }, [entries]);

  function run(command: string, argument: string) {
    switch (command) {
      case "help": return "help          List commands\napps          List desktop apps\nopen <app>    Launch an app\nls            List sample files\ncat <file>    Read a sample file\necho <text>   Print text\ndate          Show the local date and time\nhistory       Show recent commands\nclear         Clear this screen";
      case "apps": return Object.entries(apps).map(([id, app]) => `${id.padEnd(12)} ${app.name}`).join("\n");
      case "open": {
        const id = argument.toLowerCase();
        if (!Object.hasOwn(apps, id)) return "Usage: open <app>. Type apps for the list.";
        onOpen(id);
        return `Opened ${apps[id]!.name}.`;
      }
      case "ls": return Object.keys(files).join("  ");
      case "cat": return Object.hasOwn(files, argument) ? files[argument as keyof typeof files] : "File unavailable. Type ls for the list.";
      case "echo": return argument;
      case "date": return new Date().toLocaleString();
      case "history": return [...history, "history"].slice(-maxHistory).join("\n");
      default: return `Unknown command: ${command}. Type help for the list.`;
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = line.trim();
    if (!value) return;
    const split = value.search(/\s/);
    const command = (split < 0 ? value : value.slice(0, split)).toLowerCase();
    const argument = split < 0 ? "" : value.slice(split).trimStart();
    setHistory((current) => [...current, value].slice(-maxHistory));
    setHistoryIndex(null);
    setLine("");
    if (command === "clear") {
      setEntries([]);
      return;
    }

    const output = run(command, argument);
    setEntries((current) => [...current, { command: value, output }].slice(-maxHistory));
  }

  function recall(event: KeyboardEvent<HTMLInputElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !history.length) return;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    if (historyIndex === null && event.key === "ArrowDown") return;
    event.preventDefault();
    if (historyIndex === null) setDraft(line);
    const index = Math.max(0, (historyIndex ?? history.length) + (event.key === "ArrowUp" ? -1 : 1));
    setHistoryIndex(index < history.length ? index : null);
    setLine(history[index] ?? draft);
  }

  return (
    <>
      <DesktopScrollArea className="window__body terminal">
        <div ref={log} role="log" aria-label="Terminal output">
          <p className="terminal__intro">gabecodez.dev terminal · Type <strong>help</strong> to get started.</p>
          {entries.map(({ command, output }, index) => (
            <div className="terminal__entry" key={index}>
              <p><span aria-hidden="true">&gt; </span>{command}</p>
              {output && <pre>{output}</pre>}
            </div>
          ))}
        </div>
      </DesktopScrollArea>
      <form className="terminal__prompt" onSubmit={submit}>
        <label htmlFor="terminal-command"><span aria-hidden="true">&gt;</span><span className="sr-only">Terminal command</span></label>
        <input id="terminal-command" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false}
          maxLength={240} value={line} onChange={(event) => {
            setHistoryIndex(null);
            setLine(event.target.value);
          }} onKeyDown={recall} />
        <button className="btn" type="submit">Run</button>
      </form>
    </>
  );
}
