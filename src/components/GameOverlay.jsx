import React, { useEffect, useRef } from "react";
import { createGameEngine } from "../game/engine.js";

function GameOverlay({ onClose }) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = createGameEngine(canvas);
    engineRef.current = engine;
    engine.start();

    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
      engine.stop();
    };
  }, [onClose]);

  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <div className="overlayInner">
        <div className="overlayTopbar">
          <div>
            <div className="overlayTitle">KAM: Cell Dish</div>
            <div className="overlayHint">
              Move mouse to steer. Eat pellets. Avoid bigger cells. ESC closes.
            </div>
          </div>
          <button className="closeBtn" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="canvasWrap">
          <canvas ref={canvasRef} />
        </div>
      </div>
    </div>
  );
}

export default React.memo(GameOverlay);