import { create } from "zustand";
import { persist } from "zustand/middleware";
export type Result = {
  date: string;
  wpm: number;
  accuracy: number;
  errors: number;
  seconds: number;
  mode: string;
  missed?: Record<string, number>;
};
type Store = {
  theme: "light" | "dark";
  history: Result[];
  toggle: () => void;
  add: (r: Result) => void;
  clear: () => void;
};
export const useStore = create<Store>()(
  persist(
    (set) => ({
      theme: "dark",
      history: [],
      toggle: () =>
        set((s) => ({ theme: s.theme === "dark" ? "light" : "dark" })),
      add: (r) => set((s) => ({ history: [r, ...s.history].slice(0, 500) })),
      clear: () => set({ history: [] }),
    }),
    { name: "typeflow-v1" },
  ),
);
