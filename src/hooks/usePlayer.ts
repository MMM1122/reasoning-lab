"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** Replays a precomputed array of immutable frames: play, pause, step, reset, speed. */
export function usePlayer(length: number, opts: { initialSpeed?: number; resetKey?: unknown } = {}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(opts.initialSpeed ?? 4); // frames per second
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setIndex(0);
    setPlaying(false);
  }, [opts.resetKey, length]);

  useEffect(() => {
    if (!playing) return;
    timer.current = setInterval(() => {
      setIndex((i) => {
        if (i >= length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 1000 / speed);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [playing, speed, length]);

  const play = useCallback(() => {
    setIndex((i) => (i >= length - 1 ? 0 : i));
    setPlaying(true);
  }, [length]);
  const pause = useCallback(() => setPlaying(false), []);
  const forward = useCallback(() => setIndex((i) => Math.min(length - 1, i + 1)), [length]);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  const reset = useCallback(() => {
    setPlaying(false);
    setIndex(0);
  }, []);
  const toEnd = useCallback(() => {
    setPlaying(false);
    setIndex(Math.max(0, length - 1));
  }, [length]);

  return { index: Math.min(index, Math.max(0, length - 1)), setIndex, playing, play, pause, forward, back, reset, toEnd, speed, setSpeed, length, atEnd: index >= length - 1 };
}

export type Player = ReturnType<typeof usePlayer>;
