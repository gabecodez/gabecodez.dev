import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { DesktopScrollArea } from "./DesktopScrollArea";

const lanes = ["Left", "Center", "Right"];
const travelSteps = 9;
const maxMisses = 3;

type Round = {
  phase: "ready" | "playing" | "paused" | "over";
  receiver: number;
  signal: number;
  step: number;
  score: number;
  misses: number;
};

const initialRound: Round = { phase: "ready", receiver: 1, signal: 1, step: 0, score: 0, misses: 0 };

function land(round: Round, nextSignal: number) {
  const caught = round.receiver === round.signal;
  const misses = round.misses + (caught ? 0 : 1);
  return {
    ...round,
    step: 0,
    score: round.score + (caught ? 1 : 0),
    misses,
    signal: nextSignal,
    phase: misses >= maxMisses ? "over" as const : round.phase,
  };
}

const randomLane = () => Math.floor(Math.random() * lanes.length);

export function SignalCatch({ foreground, motion }: { foreground: boolean; motion: boolean }) {
  const [round, setRound] = useState(initialRound);
  const [stepMode, setStepMode] = useState<boolean | undefined>();
  const board = useRef<HTMLDivElement>(null);
  const turnByTurn = stepMode ?? !motion;
  const { phase, receiver, signal, step, score, misses } = round;
  const live = phase === "playing";
  const delay = Math.max(78, 185 - score * 7);

  useEffect(() => {
    function pause() {
      setRound((current) => current.phase === "playing" ? { ...current, phase: "paused" } : current);
    }
    function pauseHidden() {
      if (document.hidden) pause();
    }
    if (!foreground) pause();
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", pauseHidden);
    return () => {
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", pauseHidden);
    };
  }, [foreground]);

  useEffect(() => {
    if (!foreground || !live || turnByTurn) return;
    const timer = window.setInterval(() => {
      const nextSignal = randomLane();
      setRound((current) => {
        if (current.phase !== "playing") return current;
        return current.step < travelSteps ? { ...current, step: current.step + 1 } : land(current, nextSignal);
      });
    }, delay);
    return () => window.clearInterval(timer);
  }, [foreground, live, turnByTurn, delay]);

  function startOrPause() {
    const nextSignal = randomLane();
    setRound((current) => {
      if (current.phase === "playing") return { ...current, phase: "paused" };
      if (current.phase === "paused") return { ...current, phase: "playing" };
      return { ...initialRound, phase: "playing", signal: nextSignal };
    });
    if (!live) board.current?.focus({ preventScroll: true });
  }

  function choose(lane: number, commit = true) {
    const nextSignal = randomLane();
    setRound((current) => {
      if (current.phase !== "playing") return current;
      const next = { ...current, receiver: Math.max(0, Math.min(lanes.length - 1, lane)) };
      return turnByTurn && commit ? land(next, nextSignal) : next;
    });
  }

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (!live || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      choose(receiver + (event.key === "ArrowLeft" ? -1 : 1), false);
    } else if ((event.key === " " || event.key === "Enter") && event.target === event.currentTarget) {
      event.preventDefault();
      if (turnByTurn) choose(receiver);
      else startOrPause();
    } else if (/^[1-3]$/.test(event.key) && !event.repeat) {
      event.preventDefault();
      choose(Number(event.key) - 1);
    }
  }

  const startLabel = live ? "Pause" : phase === "paused" ? "Resume" : phase === "over" ? "Play again" : "Start game";
  const status = phase === "over" ? `Game over. Final score ${score}.` :
    phase === "paused" ? "Paused." : live ? `Signal in the ${lanes[signal]!.toLowerCase()} lane. Score ${score}. ${maxMisses - misses} lives left.` : "";

  return (
    <DesktopScrollArea className="window__body arcade">
      <p id="arcade-instructions">Catch signals in the matching lane. Use ← and →, press 1–3, or tap a lane.</p>
      <div className="arcade__score" aria-hidden="true">
        <span>Score <strong>{score}</strong></span><span>Lives <strong>{maxMisses - misses}</strong></span>
      </div>
      <div ref={board} className="arcade__board" role="group" tabIndex={0} aria-label="Signal lanes"
        aria-describedby="arcade-instructions" onKeyDown={keys}>
        {lanes.map((lane, index) => (
          <button type="button" className="arcade__lane" key={lane} aria-label={`${lane} lane (${index + 1})`}
            aria-pressed={index === receiver} disabled={!live} onClick={() => choose(index)}>
            {index === signal && (live || phase === "paused") && (
              <span className="arcade__signal" aria-hidden="true" style={{ top: `${6 + step / travelSteps * 62}%` }} />
            )}
            <span className="arcade__receiver" aria-hidden="true" />
            <span className="arcade__lane-name">{lane}</span>
          </button>
        ))}
      </div>
      <p className="arcade__status" role="status">{status}</p>
      <div className="arcade__actions">
        <button className="btn" type="button" onClick={startOrPause}>{startLabel}</button>
        <label><input type="checkbox" checked={turnByTurn} onChange={(event) => setStepMode(event.target.checked)} />
          Turn by turn
        </label>
      </div>
      {turnByTurn && <p>Choose a lane to catch each signal. With the arrow keys, press Enter to catch.</p>}
    </DesktopScrollArea>
  );
}
