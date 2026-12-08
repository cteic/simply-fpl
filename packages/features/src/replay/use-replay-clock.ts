import { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import {
  createReplayClock,
  pauseReplayClock,
  playReplayClock,
  restartReplayClock,
  seekReplayClock,
  setReplaySpeed,
  tickReplayClock,
} from './replay-clock';
import type { ReplayClockInit, ReplayClockState } from './replay-clock';
import type { ReplaySpeed } from './types';

export interface UseReplayClockResult {
  state: ReplayClockState;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  restart: () => void;
  seek: (gw: number) => void;
  setSpeed: (speed: ReplaySpeed) => void;
}

const RAF_FALLBACK_INTERVAL_MS = 50;

interface ReplayLoopRefs {
  lastTickRef: { current: number | null };
  playingRef: { current: boolean };
  setState: Dispatch<SetStateAction<ReplayClockState>>;
}

function startReplayLoop({ lastTickRef, playingRef, setState }: ReplayLoopRefs): () => void {
  let frame: ReturnType<typeof setTimeout> | number | null = null;
  let isCancelled = false;
  const shouldUseRaf =
    typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function';

  function step(now: number): void {
    if (isCancelled) return;
    const last = lastTickRef.current ?? now;
    const dt = Math.max(0, now - last);
    lastTickRef.current = now;
    if (dt > 0) {
      setState((prev) => tickReplayClock(prev, dt));
    }
    if (!playingRef.current) return;
    if (shouldUseRaf) {
      frame = window.requestAnimationFrame(step);
    } else {
      frame = setTimeout(() => step(Date.now()), RAF_FALLBACK_INTERVAL_MS);
    }
  }

  if (shouldUseRaf) {
    frame = window.requestAnimationFrame(step);
  } else {
    frame = setTimeout(() => step(Date.now()), RAF_FALLBACK_INTERVAL_MS);
  }

  return () => {
    isCancelled = true;
    if (frame !== null) {
      if (shouldUseRaf) window.cancelAnimationFrame(frame as number);
      else clearTimeout(frame as unknown as ReturnType<typeof setTimeout>);
    }
    lastTickRef.current = null;
  };
}

export function useReplayClock(init: ReplayClockInit = {}): UseReplayClockResult {
  const [state, setState] = useState<ReplayClockState>(() => createReplayClock(init));
  const lastTickRef = useRef<number | null>(null);
  const playingRef = useRef<boolean>(state.status === 'playing');

  useEffect(() => {
    playingRef.current = state.status === 'playing';
  }, [state.status]);

  useEffect(() => {
    if (state.status !== 'playing') {
      lastTickRef.current = null;
      return undefined;
    }
    return startReplayLoop({ lastTickRef, playingRef, setState });
  }, [state.status]);

  const play = () => setState(playReplayClock);
  const pause = () => setState(pauseReplayClock);
  const toggle = () =>
    setState((s) => (s.status === 'playing' ? pauseReplayClock(s) : playReplayClock(s)));
  const restart = () => setState(restartReplayClock);
  const seek = (gw: number) => setState((s) => seekReplayClock(s, gw));
  const setSpeed = (speed: ReplaySpeed) => setState((s) => setReplaySpeed(s, speed));

  return { state, play, pause, toggle, restart, seek, setSpeed };
}
