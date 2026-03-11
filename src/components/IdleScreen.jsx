import { useMemo, useState, useCallback } from "react";
import { usePersistentTimer } from "../app/usePersistentTimer.js";
import KamLogo from "./KamLogo.jsx";
import EasterEggHotspot from "./EasterEggHotspot.jsx";
import GameOverlay from "./GameOverlay.jsx";

export default function IdleScreen() {
  const { formatted } = usePersistentTimer();
  const [open, setOpen] = useState(false);

  // IMPORTANT: stable callbacks so GameOverlay does not restart 100 times a second
  const openGame = useCallback(() => setOpen(true), []);
  const closeGame = useCallback(() => setOpen(false), []);

  const timerMarkup = useMemo(() => {
    return (
      <div className="timer" aria-label="idle timer">
        <div className="timePart">
          <div className="time">{formatted.hours}</div>
          <div className="label">h</div>
        </div>
        <div className="timePart">
          <div className="time">{formatted.minutes}</div>
          <div className="label">m</div>
        </div>
        <div className="timePart">
          <div className="time">{formatted.seconds}</div>
          <div className="label">s</div>
        </div>
        <div className="timePart">
          <div className="time ms">{formatted.milliseconds}</div>
          <div className="label ms">ms</div>
        </div>
      </div>
    );
  }, [formatted.hours, formatted.minutes, formatted.seconds, formatted.milliseconds]);

  return (
    <div className="bg">
      <div className="noise" />


      <EasterEggHotspot onTrigger={openGame} />

      <div className="centerWrap">
        <div>
          <h1 className="title">you have been idled for</h1>
          {timerMarkup}
        </div>
      </div>

      <footer className="footer">
        Copyright © Khandakar Mahin. All Rights Reserved. 2026
      </footer>

      {open ? <GameOverlay onClose={closeGame} /> : null}
    </div>
  );
}