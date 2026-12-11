"use client";
import { useState, useEffect, useRef } from "react";
import { useStore } from "../lib/store";
import { analyze, localLesson } from "../lib/coach";
import { lessons } from "../lib/lessons";
export default function Home() {
  const { theme, history, toggle, add, clear } = useStore();
  const [ready, setReady] = useState(false),
    [mode, setMode] = useState("Beginner"),
    [limit, setLimit] = useState(60),
    [index, setIndex] = useState(0),
    [custom, setCustom] = useState(""),
    [typed, setTyped] = useState(""),
    [elapsed, setElapsed] = useState(0),
    [done, setDone] = useState(false),
    [attempts, setAttempts] = useState(0),
    [errors, setErrors] = useState(0),
    [page, setPage] = useState("Practice");
  const [topic, setTopic] = useState("General"),
    [generated, setGenerated] = useState(""),
    [source, setSource] = useState(""),
    [busy, setBusy] = useState(false);
  const missed = useRef<Record<string, number>>({});
  const start = useRef(0),
    finished = useRef(false),
    input = useRef<HTMLTextAreaElement>(null);
  const base =
    mode === "AI Coach"
      ? generated
      : mode === "Custom"
        ? custom.trim()
        : lessons[mode][index % lessons[mode].length];
  const target =
    limit && mode !== "Custom" ? Array(8).fill(base).join(" ") : base;
  const correct = Array.from(typed).filter(
    (c, i) => c === Array.from(target)[i],
  ).length;
  const wpm = elapsed ? Math.round((correct * 12) / Math.max(1, elapsed)) : 0,
    accuracy = attempts
      ? Math.round((100 * (attempts - errors)) / attempts)
      : 100;
  useEffect(() => {
    setReady(true);
  }, []);
  function reset() {
    missed.current = {};
    start.current = 0;
    finished.current = false;
    setTyped("");
    setElapsed(0);
    setDone(false);
    setAttempts(0);
    setErrors(0);
  }
  function finish(value = typed, a = attempts, e = errors) {
    if (finished.current || !start.current) return;
    finished.current = true;
    const seconds = Math.max(
      1,
      Math.min(limit || Infinity, (Date.now() - start.current) / 1000),
    );
    const n = Array.from(value).filter(
      (c, i) => c === Array.from(target)[i],
    ).length;
    setElapsed(seconds);
    setDone(true);
    add({
      date: new Date().toISOString(),
      wpm: Math.round((n * 12) / seconds),
      accuracy: a ? Math.round((100 * (a - e)) / a) : 100,
      errors: e,
      seconds,
      mode,
      missed: { ...missed.current },
    });
  }
  useEffect(() => {
    if (!start.current || done) return;
    const timer = setInterval(() => {
      const t = (Date.now() - start.current) / 1000;
      setElapsed(Math.min(limit || Infinity, t));
      if (limit && t >= limit) finish();
    }, 100);
    return () => clearInterval(timer);
  }, [typed, done, limit, attempts, errors]);
  function change(v: string) {
    if (done || !target) return;
    if (!start.current && v) {
      start.current = Date.now();
      setElapsed(0.01);
    }
    let a = attempts,
      e = errors;
    let prefix = 0;
    while (
      prefix < typed.length &&
      prefix < v.length &&
      typed[prefix] === v[prefix]
    )
      prefix++;
    for (let i = prefix; i < v.length; i++) {
      a++;
      if (v[i] !== target[i]) {
        e++;
        const k = target[i];
        if (k) missed.current[k] = (missed.current[k] ?? 0) + 1;
      }
    }
    setTyped(v);
    setAttempts(a);
    setErrors(e);
    if (v.length === target.length) finish(v, a, e);
  }
  const records = ready ? history : [];
  const best = Math.max(0, ...records.map((r) => r.wpm));
  const coach = analyze(records);
  async function generate() {
    if (busy) return;
    setBusy(true);
    let result = {
      text: localLesson(topic, coach.difficulty, coach.weak),
      source: "Built-in",
    };
    try {
      const r = await fetch("/api/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          difficulty: coach.difficulty,
          weak: coach.weak,
        }),
      });
      if (r.ok) result = await r.json();
    } catch {
    } finally {
      setGenerated(result.text);
      setSource(result.source);
      setMode("AI Coach");
      setPage("Practice");
      reset();
      setBusy(false);
    }
  }
  return (
    <main data-theme={ready ? theme : "dark"}>
      <div className="shell">
        <header>
          <div>
            <h1>
              ⌨ TypeFlow<span>.</span>
            </h1>
            <p>Build confidence, one keystroke at a time.</p>
          </div>
          <button onClick={toggle}>
            {ready && theme === "light" ? "Dark" : "Light"} mode
          </button>
        </header>
        <nav>
          {["Practice", "History", "AI Coach"].map((p) => (
            <button
              key={p}
              className={page === p ? "active" : ""}
              onClick={() => {
                reset();
                setPage(p);
              }}
            >
              {p}
            </button>
          ))}
        </nav>
        {page === "Practice" ? (
          <>
            <section className="panel">
              <div className="controls">
                <label>
                  Lesson
                  <select
                    value={mode}
                    onChange={(e) => {
                      setMode(e.target.value);
                      setIndex(0);
                      reset();
                    }}
                  >
                    {[
                      ...Object.keys(lessons),
                      "Custom",
                      ...(generated ? ["AI Coach"] : []),
                    ].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Duration
                  <select
                    value={limit}
                    onChange={(e) => {
                      setLimit(+e.target.value);
                      reset();
                    }}
                  >
                    {[15, 30, 60, 120, 0].map((t) => (
                      <option key={t} value={t}>
                        {t ? t + " seconds" : "Untimed"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {mode === "Custom" && (
                <textarea
                  className="custom"
                  placeholder="Enter your own practice text"
                  value={custom}
                  onChange={(e) => {
                    setCustom(e.target.value);
                    reset();
                  }}
                />
              )}
              {mode === "AI Coach" && (
                <p className="hint">Personalized lesson · {source}</p>
              )}
              <div className="stats">
                {[
                  [wpm, "WPM"],
                  [accuracy + "%", "Accuracy"],
                  [
                    limit
                      ? Math.max(0, Math.ceil(limit - elapsed))
                      : Math.floor(elapsed),
                    "Seconds",
                  ],
                  [errors, "Errors"],
                ].map(([v, l]) => (
                  <div key={l}>
                    <strong>{v}</strong>
                    <small>{l}</small>
                  </div>
                ))}
              </div>
              <div className="track">
                <div
                  style={{
                    width:
                      (target.length
                        ? (typed.length / target.length) * 100
                        : 0) + "%",
                  }}
                />
              </div>
              <div className="passage" aria-label="Practice passage">
                {target
                  ? target
                      .split("")
                      .slice(Math.max(0, typed.length - 60), typed.length + 240)
                      .map((c, j) => {
                        const i = j + Math.max(0, typed.length - 60);
                        return (
                          <span
                            key={i}
                            className={
                              i < typed.length
                                ? typed[i] === c
                                  ? "correct"
                                  : "wrong"
                                : i === typed.length
                                  ? "cursor"
                                  : ""
                            }
                          >
                            {c}
                          </span>
                        );
                      })
                  : "Enter custom text to begin."}
              </div>
              <textarea
                ref={input}
                aria-label="Type the practice text"
                className="typing"
                value={typed}
                maxLength={target.length}
                disabled={done || !target}
                onChange={(e) => change(e.target.value)}
                onPaste={(e) => e.preventDefault()}
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="off"
                placeholder="Start typing here…"
              />
              <div className="keyboard" aria-hidden="true">
                {["qwertyuiop", "asdfghjkl", "zxcvbnm", " "].map((row) => (
                  <div key={row}>
                    {row.split("").map((k) => (
                      <kbd
                        key={k}
                        className={
                          (target[typed.length] || "").toLowerCase() === k &&
                          !done
                            ? "next"
                            : ""
                        }
                      >
                        {k === " " ? "SPACE" : k.toUpperCase()}
                      </kbd>
                    ))}
                  </div>
                ))}
              </div>
              <div className="actions">
                <button
                  className="active"
                  onClick={() => {
                    reset();
                    setTimeout(() => input.current?.focus(), 0);
                  }}
                >
                  Restart
                </button>
                <button
                  onClick={() => {
                    if (mode === "AI Coach") {
                      void generate();
                    } else {
                      setIndex((i) => i + 1);
                      reset();
                    }
                  }}
                >
                  New lesson
                </button>
                <button disabled={done || !typed} onClick={() => finish()}>
                  Finish
                </button>
              </div>
              {done && (
                <p role="status" className="result">
                  Practice complete! {wpm} WPM · {accuracy}% accuracy.
                </p>
              )}
              <p className="hint">
                The timer starts when you type. Focus on accuracy first.
              </p>
            </section>
            <div className="summary">
              <div>
                Personal best <strong>{best} WPM</strong>
              </div>
              <div>
                Completed tests <strong>{records.length}</strong>
              </div>
            </div>
          </>
        ) : page === "AI Coach" ? (
          <section className="panel">
            <h2>Personalized typing coach</h2>
            <p>
              Suggested level: {coach.difficulty} · Recent speed:{" "}
              {Math.round(coach.wpm)} WPM · Accuracy:{" "}
              {Math.round(coach.accuracy)}%
            </p>
            <p>
              Frequently missed keys:{" "}
              {coach.weak.map((k) => (k === " " ? "SPACE" : k)).join(", ") ||
                "No data yet"}
            </p>
            <p>
              {records.length < 3
                ? "Complete three tests to establish a baseline."
                : coach.accuracy < 95
                  ? "Slow down and aim for 95% accuracy."
                  : "Practice weak keys and gradually increase speed."}
            </p>
            <div className="controls">
              <label>
                Topic
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                >
                  {["General", "Business", "Developer"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            </div>
            <button
              className="active"
              disabled={busy}
              onClick={() => void generate()}
            >
              {busy ? "Generating…" : "Generate personalized lesson"}
            </button>
          </section>
        ) : (
          <section className="panel">
            <div className="actions">
              <h2>Practice history</h2>
              <button
                onClick={() => {
                  if (window.confirm("Clear all practice history?")) clear();
                }}
              >
                Clear history
              </button>
            </div>
            <p>
              Best: {best} WPM · Average accuracy:{" "}
              {records.length
                ? Math.round(
                    records.reduce((s, r) => s + r.accuracy, 0) /
                      records.length,
                  )
                : 0}
              %
            </p>
            <div className="chart">
              {records
                .slice(0, 15)
                .reverse()
                .map((r, i) => (
                  <div
                    key={i}
                    title={r.wpm + " WPM"}
                    style={{
                      height:
                        Math.max(2, (r.wpm / Math.max(1, best)) * 100) + "%",
                    }}
                  />
                ))}
            </div>
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    {["Date", "Lesson", "WPM", "Accuracy", "Errors"].map(
                      (h) => (
                        <th key={h}>{h}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {records.map((r, i) => (
                    <tr key={i}>
                      <td>{new Date(r.date).toLocaleDateString()}</td>
                      <td>{r.mode}</td>
                      <td>{r.wpm}</td>
                      <td>{r.accuracy}%</td>
                      <td>{r.errors}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!records.length && <p>No completed tests yet.</p>}
          </section>
        )}
        <footer>TypeFlow · Your progress stays on this device.</footer>
      </div>
    </main>
  );
}
