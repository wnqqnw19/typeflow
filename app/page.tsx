"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { analyze, localLesson } from "../lib/coach";
import { lessons } from "../lib/lessons";
import { useStore, type Result } from "../lib/store";

const navItems = [["Practice", "⌨"], ["AI Coach", "✦"], ["History", "▥"], ["Lessons", "▤"], ["Custom Text", "✎"], ["Settings", "⚙"]] as const;
const keyRows = ["qwertyuiop", "asdfghjkl", "zxcvbnm", " "];
const topicLabel = (topic: string) => topic === "General" ? "General English" : `${topic} English`;

export default function Home() {
  const { theme, history, toggle, add, clear } = useStore();
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState("Beginner");
  const [limit, setLimit] = useState(60);
  const [index, setIndex] = useState(0);
  const [custom, setCustom] = useState("");
  const [typed, setTyped] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [done, setDone] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [errors, setErrors] = useState(0);
  const [page, setPage] = useState("Practice");
  const [topic, setTopic] = useState("General");
  const [generated, setGenerated] = useState("");
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [adaptive, setAdaptive] = useState(true);
  const [sound, setSound] = useState(true);
  const missed = useRef<Record<string, number>>({});
  const start = useRef(0);
  const finished = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);

  const base = mode === "AI Coach" ? generated : mode === "Custom" ? custom.trim() : lessons[mode][index % lessons[mode].length];
  const target = limit && mode !== "Custom" ? Array(8).fill(base).join(" ") : base;
  const correct = Array.from(typed).filter((character, position) => character === Array.from(target)[position]).length;
  const wpm = elapsed ? Math.round((correct * 12) / Math.max(1, elapsed)) : 0;
  const accuracy = attempts ? Math.round((100 * (attempts - errors)) / attempts) : 100;

  useEffect(() => setReady(true), []);

  function reset() {
    missed.current = {};
    start.current = 0;
    finished.current = false;
    setTyped(""); setElapsed(0); setDone(false); setAttempts(0); setErrors(0);
  }

  function finish(value = typed, totalAttempts = attempts, totalErrors = errors) {
    if (finished.current || !start.current) return;
    finished.current = true;
    const seconds = Math.max(1, Math.min(limit || Infinity, (Date.now() - start.current) / 1000));
    const correctCharacters = Array.from(value).filter((character, position) => character === Array.from(target)[position]).length;
    setElapsed(seconds); setDone(true);
    add({ date: new Date().toISOString(), wpm: Math.round((correctCharacters * 12) / seconds), accuracy: totalAttempts ? Math.round((100 * (totalAttempts - totalErrors)) / totalAttempts) : 100, errors: totalErrors, seconds, mode, missed: { ...missed.current } });
  }

  useEffect(() => {
    if (!start.current || done) return;
    const timer = window.setInterval(() => {
      const time = (Date.now() - start.current) / 1000;
      setElapsed(Math.min(limit || Infinity, time));
      if (limit && time >= limit) finish();
    }, 100);
    return () => window.clearInterval(timer);
  }, [typed, done, limit, attempts, errors]);

  function change(value: string) {
    if (done || !target) return;
    if (!start.current && value) { start.current = Date.now(); setElapsed(0.01); }
    let totalAttempts = attempts, totalErrors = errors, prefix = 0;
    while (prefix < typed.length && prefix < value.length && typed[prefix] === value[prefix]) prefix++;
    for (let position = prefix; position < value.length; position++) {
      totalAttempts++;
      if (value[position] !== target[position]) {
        totalErrors++;
        const expected = target[position];
        if (expected) missed.current[expected] = (missed.current[expected] ?? 0) + 1;
      }
    }
    setTyped(value); setAttempts(totalAttempts); setErrors(totalErrors);
    if (value.length === target.length) finish(value, totalAttempts, totalErrors);
  }

  const records = ready ? history : [];
  const best = Math.max(0, ...records.map((record) => record.wpm));
  const bestAccuracy = Math.max(0, ...records.map((record) => record.accuracy));
  const averageAccuracy = records.length ? Math.round(records.reduce((sum, record) => sum + record.accuracy, 0) / records.length) : 0;
  const coach = analyze(records);

  async function generate() {
    if (busy) return;
    setBusy(true);
    let result = { text: localLesson(topic, coach.difficulty, coach.weak), source: "Built-in" };
    try {
      const response = await fetch("/api/lessons", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic, difficulty: coach.difficulty, weak: coach.weak }) });
      if (response.ok) result = await response.json();
    } catch { /* Local lesson keeps coaching available offline. */ }
    finally { setGenerated(result.text); setSource(result.source); setMode("AI Coach"); setPage("Practice"); reset(); setBusy(false); }
  }

  function navigate(destination: string) {
    reset();
    if (destination === "Custom Text") { setMode("Custom"); setPage("Practice"); }
    else if (destination === "Lessons") { setMode("Beginner"); setPage("Practice"); }
    else if (destination === "Settings") toggle();
    else setPage(destination);
  }

  function nextLesson() {
    if (mode === "AI Coach") void generate();
    else { setIndex((current) => current + 1); reset(); }
  }

  async function toggleFullscreen() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
    catch { /* Fullscreen may be blocked by the browser. */ }
  }

  const activeNav = mode === "Custom" ? "Custom Text" : page;
  const level = records.length < 3 ? "Getting started" : coach.difficulty;
  const timeDisplay = limit ? Math.max(0, Math.ceil(limit - elapsed)) : Math.floor(elapsed);

  return <main data-theme={ready ? theme : "dark"}>
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">ϟ</span><div><strong>TypeFlow</strong><small>English Typing Practice</small></div><span className="version">v1.2</span></div>
      <nav className="side-nav" aria-label="Primary navigation">
        {navItems.map(([label, icon]) => <button key={label} className={activeNav === label ? "active" : ""} onClick={() => navigate(label)} title={label === "Settings" ? "Toggle color theme" : label}><span>{icon}</span>{label}{label === "AI Coach" && <em>New</em>}</button>)}
      </nav>
      <div className="sidebar-progress glass"><p>Your Progress</p><div className="level-row"><div className="level-ring" style={{ "--progress": `${Math.min(100, averageAccuracy)}%` } as CSSProperties} /><div><small>Level</small><strong>{level}</strong></div></div><div className="progress-numbers"><div><strong>{best}</strong><small>WPM<br />Best Speed</small></div><div><strong>{bestAccuracy || 100}%</strong><small>Best Accuracy</small></div></div></div>
      <div className="mountains" aria-hidden="true"><i /><i /><i /></div>
    </aside>

    <div className="workspace">
      <header className="topbar"><div><h1>Improve Your <span>English Typing</span></h1><p>Practice, get AI guidance, and build real typing confidence.</p></div><div className="header-actions"><button className="icon-button" aria-label="Notifications">♧</button><button className="theme-toggle" onClick={toggle} aria-label="Toggle color theme"><span>☼</span><i>{ready && theme === "light" ? "☾" : "☽"}</i></button></div></header>
      <nav className="top-nav" aria-label="Workspace sections">{["Practice", "AI Coach", "History", "Lessons"].map((item) => <button key={item} className={page === item ? "active" : ""} onClick={() => navigate(item)}><span>{item === "Practice" ? "⌨" : item === "AI Coach" ? "✦" : item === "History" ? "▥" : "▤"}</span>{item}</button>)}</nav>
      {page === "Practice" ? <PracticeView mode={mode} setMode={setMode} limit={limit} setLimit={setLimit} topic={topic} setTopic={setTopic} adaptive={adaptive} setAdaptive={setAdaptive} coachDifficulty={coach.difficulty} reset={reset} wpm={wpm} accuracy={accuracy} timeDisplay={timeDisplay} errors={errors} target={target} typed={typed} input={input} change={change} done={done} finish={finish} nextLesson={nextLesson} custom={custom} setCustom={setCustom} source={source} sound={sound} setSound={setSound} toggleFullscreen={toggleFullscreen} best={best} bestAccuracy={bestAccuracy} records={records} /> : page === "AI Coach" ? <CoachView coach={coach} recordsCount={records.length} topic={topic} setTopic={setTopic} busy={busy} generate={generate} /> : <HistoryView records={records} best={best} averageAccuracy={averageAccuracy} clear={clear} />}
      <footer>Your progress stays securely on this device.</footer>
    </div>
  </main>;
}

type PracticeProps = { mode: string; setMode: (value: string) => void; limit: number; setLimit: (value: number) => void; topic: string; setTopic: (value: string) => void; adaptive: boolean; setAdaptive: (value: boolean) => void; coachDifficulty: string; reset: () => void; wpm: number; accuracy: number; timeDisplay: number; errors: number; target: string; typed: string; input: RefObject<HTMLTextAreaElement | null>; change: (value: string) => void; done: boolean; finish: () => void; nextLesson: () => void; custom: string; setCustom: (value: string) => void; source: string; sound: boolean; setSound: (value: boolean) => void; toggleFullscreen: () => Promise<void>; best: number; bestAccuracy: number; records: Result[] };

function PracticeView(props: PracticeProps) {
  const { mode, setMode, limit, setLimit, topic, setTopic, adaptive, setAdaptive, coachDifficulty, reset, wpm, accuracy, timeDisplay, errors, target, typed, input, change, done, finish, nextLesson, custom, setCustom, source, sound, setSound, toggleFullscreen, best, bestAccuracy, records } = props;
  const metricCards = [["speed", "ϟ", wpm, "WPM", "Typing Speed"], ["accuracy", "◎", `${accuracy}%`, "", "Accuracy"], ["time", "◴", timeDisplay, limit ? "s left" : "s", "Time"], ["errors", "△", errors, "", "Errors"]];
  const nextKey = (target[typed.length] || "").toLowerCase();
  return <>
    <section className="control-bar glass">
      <label><span>♢ &nbsp; Lesson</span><select value={mode} onChange={(event) => { setMode(event.target.value); reset(); }}>{[...Object.keys(lessons), "Custom", ...(mode === "AI Coach" ? ["AI Coach"] : [])].map((item) => <option key={item}>{item}</option>)}</select></label>
      <label><span>▱ &nbsp; Category</span><select value={topic} onChange={(event) => setTopic(event.target.value)}>{["General", "Business", "Developer"].map((item) => <option key={item} value={item}>{topicLabel(item)}</option>)}</select></label>
      <label><span>◴ &nbsp; Duration</span><select value={limit} onChange={(event) => { setLimit(+event.target.value); reset(); }}>{[15, 30, 60, 120, 0].map((seconds) => <option key={seconds} value={seconds}>{seconds ? `${seconds} seconds` : "Untimed"}</option>)}</select></label>
      <button className={`adaptive ${adaptive ? "enabled" : ""}`} aria-pressed={adaptive} onClick={() => { const enabled = !adaptive; setAdaptive(enabled); if (enabled && mode !== "Custom" && mode !== "AI Coach") setMode(coachDifficulty); reset(); }}><span>✦ Adaptive Mode</span><i /></button>
    </section>
    {mode === "Custom" && <section className="custom-box glass"><label htmlFor="custom-text">Your custom practice text</label><textarea id="custom-text" value={custom} placeholder="Paste or write the text you want to practice…" onChange={(event) => { setCustom(event.target.value); reset(); }} /></section>}
    <section className="metrics">{metricCards.map(([kind, icon, value, suffix, label]) => <article className={`metric ${kind}`} key={kind}><span className="metric-icon">{icon}</span><div><strong>{value}<small>{suffix}</small></strong><p>{label}</p></div></article>)}</section>
    <section className="practice-card glass">
      <div className="practice-heading"><div><span className="quote">❝</span><strong>Practice Text</strong><em>{mode} · {topicLabel(topic)}{mode === "AI Coach" && source ? ` · ${source}` : ""}</em></div><div className="practice-tools"><button onClick={nextLesson} aria-label="Refresh practice text">↻</button><button onClick={() => setSound(!sound)} aria-label="Toggle sound" aria-pressed={sound}>{sound ? "◖))" : "◖×"}</button><button onClick={() => void toggleFullscreen()} aria-label="Toggle fullscreen">⛶</button></div></div>
      <div className="passage" aria-label="Practice passage">{target ? target.split("").slice(Math.max(0, typed.length - 55), typed.length + 220).map((character, offset) => { const position = offset + Math.max(0, typed.length - 55); return <span key={position} className={position < typed.length ? typed[position] === character ? "correct" : "wrong" : position === typed.length ? "cursor" : ""}>{character}</span>; }) : "Enter custom text above to begin."}</div>
      <div className={`typing-wrap ${typed && !done ? "is-active" : ""}`}><textarea ref={input} aria-label="Type the practice text" value={typed} maxLength={target.length} disabled={done || !target} onChange={(event) => change(event.target.value)} onPaste={(event) => event.preventDefault()} spellCheck={false} autoCorrect="off" autoCapitalize="off" placeholder="Start typing here…" /><div className="typing-progress" style={{ width: `${target.length ? (typed.length / target.length) * 100 : 0}%` }} /></div>
      <div className="keyboard" aria-hidden="true">{keyRows.map((row) => <div key={row}>{row.split("").map((key) => <kbd key={key} className={nextKey === key && !done ? "next" : ""}>{key === " " ? "SPACE" : key.toUpperCase()}</kbd>)}</div>)}</div>
      <div className="practice-actions"><button className="primary" onClick={() => { reset(); window.setTimeout(() => input.current?.focus(), 0); }}>▷ <span>{typed || done ? "Restart" : "Start / Restart"}</span></button><button onClick={nextLesson}>⤨ <span>New Text</span></button><button disabled={done || !typed} onClick={finish}>⚑ <span>Finish</span></button></div>
      {done && <p role="status" className="result">Practice complete — {wpm} WPM with {accuracy}% accuracy.</p>}
      <p className="practice-note">ⓘ &nbsp; The timer starts when you begin typing. Focus on accuracy first, then improve your speed.</p>
    </section>
    <section className="summary-cards"><article><span className="summary-icon gold">♛</span><div><p>Personal Best</p><strong>{best} WPM</strong><small>{records.length ? "Your fastest recorded test" : "Complete a test to set your best"}</small></div></article><article><span className="summary-icon cyan">◎</span><div><p>Best Accuracy</p><strong>{bestAccuracy || 100}%</strong><small>{records.length ? "Keep building consistency" : "Accuracy starts with focus"}</small></div></article><article><span className="summary-icon purple">▣</span><div><p>Completed Tests</p><strong>{records.length}</strong></div><div className="mini-chart">{records.slice(0, 7).reverse().map((record, index) => <i key={`${record.date}-${index}`} style={{ height: `${Math.max(15, (record.wpm / Math.max(1, best)) * 100)}%` }} />)}</div></article></section>
  </>;
}

function CoachView({ coach, recordsCount, topic, setTopic, busy, generate }: { coach: ReturnType<typeof analyze>; recordsCount: number; topic: string; setTopic: (value: string) => void; busy: boolean; generate: () => Promise<void> }) {
  return <section className="feature-page glass"><div className="feature-hero"><span>✦</span><div><small>TYPEFLOW INTELLIGENCE</small><h2>Your personalized AI coach</h2><p>Lessons shaped by your recent speed, accuracy, and frequently missed keys.</p></div></div><div className="coach-grid"><article><small>Suggested level</small><strong>{coach.difficulty}</strong></article><article><small>Recent speed</small><strong>{Math.round(coach.wpm)} WPM</strong></article><article><small>Recent accuracy</small><strong>{Math.round(coach.accuracy)}%</strong></article></div><div className="insight-box"><div><small>KEYS TO PRACTICE</small><p>{coach.weak.map((key) => key === " " ? "SPACE" : key.toUpperCase()).join("  ·  ") || "Complete a few tests to discover your focus keys."}</p></div><p>{recordsCount < 3 ? "Complete three tests to establish a reliable baseline." : coach.accuracy < 95 ? "Slow down slightly and aim for at least 95% accuracy." : "You are ready to build speed while reinforcing your weak keys."}</p></div><div className="coach-action"><label><span>Lesson topic</span><select value={topic} onChange={(event) => setTopic(event.target.value)}>{["General", "Business", "Developer"].map((item) => <option key={item}>{item}</option>)}</select></label><button className="primary" disabled={busy} onClick={() => void generate()}>{busy ? "Generating…" : "✦ Generate personalized lesson"}</button></div></section>;
}

function HistoryView({ records, best, averageAccuracy, clear }: { records: Result[]; best: number; averageAccuracy: number; clear: () => void }) {
  return <section className="feature-page glass"><div className="history-heading"><div><small>YOUR ACTIVITY</small><h2>Practice history</h2><p>Every session is another step toward effortless typing.</p></div><button onClick={() => { if (window.confirm("Clear all practice history?")) clear(); }}>Clear history</button></div><div className="coach-grid"><article><small>Personal best</small><strong>{best} WPM</strong></article><article><small>Average accuracy</small><strong>{averageAccuracy}%</strong></article><article><small>Completed tests</small><strong>{records.length}</strong></article></div><div className="history-chart">{records.slice(0, 15).reverse().map((record, index) => <div key={`${record.date}-${index}`} title={`${record.wpm} WPM`}><i style={{ height: `${Math.max(3, (record.wpm / Math.max(1, best)) * 100)}%` }} /></div>)}</div><div className="table-wrap"><table><thead><tr>{["Date", "Lesson", "WPM", "Accuracy", "Errors"].map((heading) => <th key={heading}>{heading}</th>)}</tr></thead><tbody>{records.map((record, index) => <tr key={`${record.date}-${index}`}><td>{new Date(record.date).toLocaleDateString()}</td><td>{record.mode}</td><td><strong>{record.wpm}</strong></td><td>{record.accuracy}%</td><td>{record.errors}</td></tr>)}</tbody></table></div>{!records.length && <div className="empty-state"><span>⌨</span><h3>No completed tests yet</h3><p>Start a practice session and your progress will appear here.</p></div>}</section>;
}
