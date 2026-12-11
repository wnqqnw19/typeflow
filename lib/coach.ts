import type { Result } from "./store";
import { lessons } from "./lessons";
export function analyze(history: Result[]) {
  const recent = history.slice(0, 10),
    counts: Record<string, number> = {};
  for (const r of recent)
    for (const [k, n] of Object.entries(r.missed ?? {}))
      counts[k] = (counts[k] ?? 0) + n;
  const accuracy = recent.length
    ? recent.reduce((s, r) => s + r.accuracy, 0) / recent.length
    : 0;
  const wpm = recent.length
    ? recent.reduce((s, r) => s + r.wpm, 0) / recent.length
    : 0;
  return {
    weak: Object.keys(counts)
      .sort((a, b) => counts[b] - counts[a])
      .slice(0, 5),
    accuracy,
    wpm,
    difficulty:
      recent.length < 3 || accuracy < 92
        ? "Beginner"
        : accuracy >= 97 && wpm >= 55
          ? "Advanced"
          : "Intermediate",
  };
}
export function localLesson(topic: string, difficulty: string, weak: string[]) {
  const pool = [
    ...lessons[difficulty],
    ...(topic === "General" ? [] : lessons[topic]),
  ];
  const score = (s: string) =>
    weak.reduce((n, k) => n + s.split(k).length - 1, 0);
  return pool
    .sort((a, b) => score(b) - score(a))
    .slice(0, 3)
    .join(" ");
}
