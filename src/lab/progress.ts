import { useSyncExternalStore } from "react";
import { load, save } from "./storage";

export type Progress = { done: Record<string, number>; badges: Record<string, number> };

let state: Progress = load<Progress>("progress") ?? { done: {}, badges: {} };
const listeners = new Set<() => void>();
const emit = () => { save("progress", state); listeners.forEach((l) => l()); };

export const progress = {
  get: () => state,
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  complete(levelId: string, badge?: string) {
    const now = Date.now();
    state = {
      done: { ...state.done, [levelId]: state.done[levelId] ?? now },
      badges: badge ? { ...state.badges, [badge]: state.badges[badge] ?? now } : state.badges,
    };
    emit();
  },
  award(badge: string) {
    if (state.badges[badge]) return;
    state = { ...state, badges: { ...state.badges, [badge]: Date.now() } };
    emit();
  },
  reset() { state = { done: {}, badges: {} }; emit(); },
};

export const useProgress = () => useSyncExternalStore(progress.subscribe, progress.get);
