"use client";

import { useEffect, useState } from "react";

const LETTERS = [
  { char: "C", color: "#111111" },
  { char: "L", color: "#111111" },
  { char: "U", color: "#111111" },
  { char: "T", color: "#E45732" },
  { char: "C", color: "#E45732" },
  { char: "H", color: "#E45732" },
] as const;

export function IntroSplash() {
  const [exiting, setExiting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, 950);

    const doneTimer = window.setTimeout(() => {
      setDone(true);
    }, 1400);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  if (done) return null;

  return (
    <div
      aria-label="Clutch"
      aria-live="polite"
      className={`clutch-splash${exiting ? " clutch-splash--exiting" : ""}`}
      role="status"
    >
      <div className="clutch-splash-row">
        {LETTERS.map((item, i) => (
          <span
            className="clutch-splash-letter"
            key={`${item.char}-${i}`}
            style={{ color: item.color, animationDelay: `${i * 50}ms` }}
          >
            {item.char}
          </span>
        ))}
      </div>
      <div className="clutch-splash-rule" />
    </div>
  );
}
