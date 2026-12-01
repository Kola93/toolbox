import { useCallback, useEffect, useState } from 'react';

export function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeStore<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new CustomEvent('toolbox-store', { detail: key }));
}

// localStorage-backed state, kept in sync across components using the same key.
export function useStore<T>(key: string, fallback: T): [T, (v: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readStore(key, fallback));
  useEffect(() => {
    const onChange = (e: Event) => {
      if ((e as CustomEvent).detail === key) setValue(readStore(key, fallback));
    };
    window.addEventListener('toolbox-store', onChange);
    return () => window.removeEventListener('toolbox-store', onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      const next = typeof v === 'function' ? (v as (p: T) => T)(readStore(key, fallback)) : v;
      writeStore(key, next);
      setValue(next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, set];
}

export const KEYS = {
  apiKey: 'toolbox.googleApiKey',
  demo: 'toolbox.demoMode',
  saved: 'reviewRadar.savedLists',
  history: 'reviewRadar.history',
  filters: 'reviewRadar.filters',
  scoutStates: 'boothScout.booths',
  scoutPlan: 'boothScout.plan',
  scoutSettings: 'boothScout.settings',
  scoutMe: 'boothScout.me',
  scoutDay: 'boothScout.day',
  meetPeople: 'reviewRadar.meetPeople',
  shelf: 'shelfMath.items',
  shelfSettings: 'shelfMath.settings',
  bbSettings: 'bodyBurn.settings',
  bbSchedule: 'bodyBurn.schedule',
  bbCustom: 'bodyBurn.customWorkouts',
  bbLog: 'bodyBurn.log',
  bbWeights: 'bodyBurn.weights',
  bbShuffle: 'bodyBurn.shuffle',
} as const;
