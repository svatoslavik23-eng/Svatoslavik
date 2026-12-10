import { useCallback, useEffect, useMemo, useState } from "react";
import RegionSelector from "./components/RegionSelector";
import type { Operator, Region } from "./regions";

type Interval = { start: string; end: string };
type ScheduleDay = {
  date: string;
  intervals: Interval[];
  status: "planned" | "emergency" | "cancelled";
};
type ScheduleRow = ScheduleDay & { queue: string };
type AppState = {
  lastUpdatedAt: string;
  schedules: Record<string, ScheduleRow[]>;
  posts: Array<{ channelTitle: string; postUrl: string }>; 
};

function toDateTime(date: string, time: string) {
  return new Date(`${date}T${time}:00`);
}

export default function App() {
  const [group, setGroup] = useState(() => localStorage.getItem("power-group") || "1.1");
  const [region, setRegion] = useState(() => localStorage.getItem("power-region") || "");
  const [scheduleState, setScheduleState] = useState<AppState | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/state", { cache: "no-store" });
      if (!response.ok) throw new Error("Не вдалося завантажити графік");
      const data = await response.json();
      setScheduleState(data);
      setError("");
      localStorage.setItem("schedule-state", JSON.stringify(data));
    } catch {
      const cached = localStorage.getItem("schedule-state");
      if (cached) setScheduleState(JSON.parse(cached));
      setError("Показано останні збережені дані або графік недоступний.");
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const handleRegionChange = useCallback((_region: Region, _operator: Operator, nextGroup: string) => {
    setRegion(_region.id);
    setGroup(nextGroup);
  }, []);

  const days = useMemo(() => {
    if (!scheduleState || !region) return [];
    const prefix = `${region}::`;
    const rows = Object.entries(scheduleState.schedules)
      .filter(([key]) => key.startsWith(prefix))
      .flatMap(([, value]) => value)
      .filter((row) => row.queue === group);

    const unique = new Map<string, ScheduleRow>();
    rows.forEach((row) => unique.set(row.date, row));
    return [...unique.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [scheduleState, region, group]);

  const nextEvent = useMemo(() => {
    const events = days.flatMap((day) =>
      day.intervals.map((interval) => ({
        ...interval,
        date: day.date,
        status: day.status,
        startAt: toDateTime(day.date, interval.start),
        endAt: toDateTime(day.date, interval.end),
      }))
    );
    return events
      .filter((event) => event.endAt > now)
      .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())[0] ?? null;
  }, [days, now]);

  const isOutage = Boolean(nextEvent && nextEvent.startAt <= now);
  const statusText = !nextEvent
    ? "На найближчий час відключень не знайдено"
    : isOutage
      ? "Зараз за графіком немає електроенергії"
      : `Наступне відключення · ${new Date(`${nextEvent.date}T12:00:00`).toLocaleDateString("uk-UA")}`;

  const source = scheduleState?.posts?.[0];

  return (
    <main className="page">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">⚡</div>
          <div className="brand-name">СвітлоМонітор</div>
        </div>
        <div className="live-pill">
          <span className="live-dot" />
          <span>{scheduleState ? "Дані оновлено" : "Завантаження"}</span>
        </div>
      </header>

      <div className="hero-grid">
        <section className={`status-card card ${isOutage ? "is-off" : "is-on"}`} aria-live="polite">
          <div className="eyebrow">{group ? `Черга ${group}` : "Мій графік"}</div>
          <h1>{statusText}</h1>
          <div className="status-meta">
            {nextEvent && (
              <div>
                <strong>{nextEvent.start}–{nextEvent.end}</strong>
                <div>поточний інтервал</div>
              </div>
            )}
            {scheduleState && (
              <div>
                <strong>{new Date(scheduleState.lastUpdatedAt).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" })}</strong>
                <div>остання перевірка</div>
              </div>
            )}
          </div>
          {error && <p className="muted" role="status">{error}</p>}
        </section>

        <RegionSelector onChange={handleRegionChange} />
      </div>

      <section className="section-card card">
        <div className="section-head">
          <h2>Графік на найближчі дні</h2>
          <span className="muted">{days.length ? `${days.length} дні` : ""}</span>
        </div>

        {!days.length && <p className="muted">Немає даних для обраної області та черги.</p>}
        <div className="day-list">
          {days.map((day) => (
            <article className="day-row" key={day.date}>
              <h3>{new Date(`${day.date}T12:00:00`).toLocaleDateString("uk-UA", { weekday: "long", day: "numeric", month: "long" })}</h3>
              {day.status === "cancelled" ? (
                <p className="muted">Попередній графік скасовано.</p>
              ) : day.intervals.length ? (
                <div className="interval-list">
                  {day.intervals.map((interval) => (
                    <span className="interval" key={`${interval.start}-${interval.end}`}>
                      {interval.start}–{interval.end}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="muted">Відключення не заплановані.</p>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="section-card card source">
        <div className="section-head"><h2>Джерело</h2></div>
        {source?.postUrl ? (
          <a href={source.postUrl} target="_blank" rel="noreferrer">{source.channelTitle} · відкрити допис</a>
        ) : (
          <span>Офіційні Telegram-джерела та наявний кеш</span>
        )}
      </section>

      <p className="disclaimer">Графіки можуть оперативно змінюватися. Перевіряйте інформацію в офіційних джерелах.</p>
    </main>
  );
}
