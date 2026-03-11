import { useEffect, useMemo, useRef, useState } from "react";

const CHANNEL_NAME = "timerChannel";
const KEEP_ALIVE_INTERVAL = 2000;
const KEEP_ALIVE_THRESHOLD = 5000;

function pad2(n) {
  return String(n).padStart(2, "0");
}

function pad3(n) {
  return String(n).padStart(3, "0");
}

function formatElapsed(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const totalHours = Math.floor(totalMinutes / 60);

  const milliseconds = ms % 1000;
  const seconds = totalSeconds % 60;
  const minutes = totalMinutes % 60;
  const hours = totalHours;

  return {
    hours: pad2(hours),
    minutes: pad2(minutes),
    seconds: pad2(seconds),
    milliseconds: pad3(milliseconds),
  };
}

export function usePersistentTimer() {
  const [elapsedMs, setElapsedMs] = useState(0);

  const startRef = useRef(null);
  const channelRef = useRef(null);

  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = channel;

    channel.onmessage = (event) => {
      if (!event?.data) return;
      const { start, elapsed } = event.data;
      if (typeof start === "number") startRef.current = start;
      if (typeof elapsed === "number") setElapsedMs(elapsed);
    };

    const lastSeen = Number(localStorage.getItem("lastSeen") || "0");
    const hasRecentSession = lastSeen && Date.now() - lastSeen < KEEP_ALIVE_THRESHOLD;

    if (localStorage.getItem("start") && hasRecentSession) {
      startRef.current = Number(localStorage.getItem("start"));
      const storedElapsed = Number(localStorage.getItem("elapsed") || "0");
      setElapsedMs(storedElapsed);
    } else {
      startRef.current = Date.now();
      localStorage.setItem("start", String(startRef.current));
      localStorage.setItem("elapsed", "0");
    }

    return () => {
      channel.close();
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      if (startRef.current == null) return;

      const elapsed = Date.now() - startRef.current;
      setElapsedMs(elapsed);

      localStorage.setItem("elapsed", String(elapsed));
      localStorage.setItem("lastSeen", String(Date.now()));

      channelRef.current?.postMessage({
        start: startRef.current,
        elapsed,
      });
    }, 10);

    const keepAlive = setInterval(() => {
      localStorage.setItem("lastSeen", String(Date.now()));
    }, KEEP_ALIVE_INTERVAL);

    return () => {
      clearInterval(interval);
      clearInterval(keepAlive);
    };
  }, []);

  const formatted = useMemo(() => formatElapsed(elapsedMs), [elapsedMs]);

  return { elapsedMs, formatted };
}