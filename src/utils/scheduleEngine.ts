import type {
  AppSyncState,
  DayQueueSchedule,
  RegionOperatorOption,
  TimeInterval,
  UserPreferences,
} from '../types/outage';

const KYIV_TZ = 'Europe/Kyiv';
const PREFS_KEY = 'svitlo_monitor_prefs_v1';
const CACHE_KEY = 'svitlo_monitor_cache_v1';

export const DEFAULT_PREFS: UserPreferences = {
  region: 'Київ',
  operator: 'YASNO / ДТЕК Київські електромережі',
  queue: '1.1',
  notifyBeforeMinutes: 15,
  notifyOnNewSchedule: true,
  theme: 'dark',
};

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function loadCachedState(): (AppSyncState & { regions: RegionOperatorOption[] }) | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppSyncState & { regions: RegionOperatorOption[] };
  } catch {
    return null;
  }
}

export function saveCachedState(state: AppSyncState & { regions: RegionOperatorOption[] }): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function getKyivNowParts(now = new Date()): {
  dateStr: string;
  tomorrowStr: string;
  minutesSinceMidnight: number;
  secondsIntoMinute: number;
  clockText: string;
} {
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KYIV_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (t: string) => dateParts.find((p) => p.type === t)?.value ?? '00';
  const y = get('year');
  const m = get('month');
  const d = get('day');
  let hh = Number(get('hour'));
  if (hh === 24) hh = 0;
  const mm = Number(get('minute'));
  const ss = Number(get('second'));

  const tomorrowDate = new Date(now.getTime() + 86_400_000);
  const tParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KYIV_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(tomorrowDate);
  const ty = tParts.find((p) => p.type === 'year')?.value ?? y;
  const tm = tParts.find((p) => p.type === 'month')?.value ?? m;
  const td = tParts.find((p) => p.type === 'day')?.value ?? d;

  return {
    dateStr: `${y}-${m}-${d}`,
    tomorrowStr: `${ty}-${tm}-${td}`,
    minutesSinceMidnight: hh * 60 + mm,
    secondsIntoMinute: ss,
    clockText: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
  };
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDurationHuman(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `${h} год ${m} хв`;
  if (h > 0) return `${h} год`;
  return `${m} хв`;
}

export function formatDateUk(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('uk-UA', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatDateTimeUk(iso: string): string {
  try {
    return new Intl.DateTimeFormat('uk-UA', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: KYIV_TZ,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export type LivePowerPhase =
  | 'power_on'
  | 'outage_soon'
  | 'outage_planned'
  | 'outage_emergency'
  | 'cancelled';

export interface LiveQueueEvaluation {
  phase: LivePowerPhase;
  headline: string;
  sublabel: string;
  nextEventLabel: string | null;
  nextEventTime: string | null;
  secondsUntilNextEvent: number | null;
  minutesUntilOutage: number | null;
  currentOutageInterval: TimeInterval | null;
  totalOutageMinutesToday: number;
}

export function evaluateLiveQueueStatus(
  todaySchedule: DayQueueSchedule | undefined,
  tomorrowSchedule: DayQueueSchedule | undefined,
  now = new Date()
): LiveQueueEvaluation {
  const { minutesSinceMidnight, secondsIntoMinute } = getKyivNowParts(now);
  const currentSecOfDay = minutesSinceMidnight * 60 + secondsIntoMinute;

  if (todaySchedule?.status === 'cancelled') {
    return {
      phase: 'cancelled',
      headline: 'Світло є · Графіки скасовано',
      sublabel: todaySchedule.note || 'За оновленням джерел, стабілізаційні відключення на сьогодні скасовано.',
      nextEventLabel: null,
      nextEventTime: null,
      secondsUntilNextEvent: null,
      minutesUntilOutage: null,
      currentOutageInterval: null,
      totalOutageMinutesToday: 0,
    };
  }

  if (todaySchedule?.status === 'emergency' && todaySchedule.intervals.length === 0) {
    return {
      phase: 'outage_emergency',
      headline: 'Екстрені відключення',
      sublabel: todaySchedule.note || 'Діють аварійні/екстрені знеструмлення без фіксованих погодинних інтервалів.',
      nextEventLabel: null,
      nextEventTime: null,
      secondsUntilNextEvent: null,
      minutesUntilOutage: null,
      currentOutageInterval: null,
      totalOutageMinutesToday: 0,
    };
  }

  const todayIntervals = todaySchedule?.intervals ?? [];
  const totalOutageMinutesToday = todayIntervals.reduce(
    (sum, iv) => sum + (timeToMinutes(iv.end) - timeToMinutes(iv.start)),
    0
  );

  // Check if currently inside an outage interval
  for (const iv of todayIntervals) {
    const startMin = timeToMinutes(iv.start);
    const endMin = timeToMinutes(iv.end);
    if (minutesSinceMidnight >= startMin && minutesSinceMidnight < endMin) {
      const endSecOfDay = endMin * 60;
      const remainingSeconds = Math.max(0, endSecOfDay - currentSecOfDay);
      const isEmergency = todaySchedule?.status === 'emergency';

      return {
        phase: isEmergency ? 'outage_emergency' : 'outage_planned',
        headline: isEmergency ? 'Екстрене відключення' : 'Відключення за графіком',
        sublabel: `Поточний інтервал: ${iv.start} – ${iv.end}`,
        nextEventLabel: 'До увімкнення світла',
        nextEventTime: iv.end === '24:00' ? '00:00' : iv.end,
        secondsUntilNextEvent: remainingSeconds,
        minutesUntilOutage: null,
        currentOutageInterval: iv,
        totalOutageMinutesToday,
      };
    }
  }

  // Otherwise power is ON: find next upcoming outage today or tomorrow
  const upcomingToday = todayIntervals.find(
    (iv) => timeToMinutes(iv.start) > minutesSinceMidnight
  );

  if (upcomingToday) {
    const startSecOfDay = timeToMinutes(upcomingToday.start) * 60;
    const secondsUntil = Math.max(0, startSecOfDay - currentSecOfDay);
    const minutesUntil = Math.ceil(secondsUntil / 60);
    const isSoon = minutesUntil <= 60;

    return {
      phase: isSoon ? 'outage_soon' : 'power_on',
      headline: isSoon
        ? `Очікується відключення через ${minutesUntil} хв`
        : 'Світло є',
      sublabel: `Наступне планове відключення: ${upcomingToday.start} – ${upcomingToday.end}`,
      nextEventLabel: 'До відключення',
      nextEventTime: upcomingToday.start,
      secondsUntilNextEvent: secondsUntil,
      minutesUntilOutage: minutesUntil,
      currentOutageInterval: null,
      totalOutageMinutesToday,
    };
  }

  // Check tomorrow's first outage
  const tomorrowFirst = tomorrowSchedule?.status !== 'cancelled' ? tomorrowSchedule?.intervals[0] : undefined;
  if (tomorrowFirst) {
    const secondsUntilMidnight = 24 * 3600 - currentSecOfDay;
    const secondsIntoTomorrow = timeToMinutes(tomorrowFirst.start) * 60;
    const secondsUntil = secondsUntilMidnight + secondsIntoTomorrow;
    const minutesUntil = Math.ceil(secondsUntil / 60);

    return {
      phase: minutesUntil <= 60 ? 'outage_soon' : 'power_on',
      headline: minutesUntil <= 60
        ? `Очікується відключення через ${minutesUntil} хв`
        : 'Світло є',
      sublabel: `На сьогодні відключень більше немає · Завтра о ${tomorrowFirst.start}`,
      nextEventLabel: 'До наступного відключення (завтра)',
      nextEventTime: tomorrowFirst.start,
      secondsUntilNextEvent: secondsUntil,
      minutesUntilOutage: minutesUntil,
      currentOutageInterval: null,
      totalOutageMinutesToday,
    };
  }

  return {
    phase: 'power_on',
    headline: 'Світло є',
    sublabel:
      todayIntervals.length > 0
        ? 'Усі заплановані на сьогодні відключення вже завершились.'
        : 'На сьогодні та завтра відключень для вашої черги не зафіксовано.',
    nextEventLabel: null,
    nextEventTime: null,
    secondsUntilNextEvent: null,
    minutesUntilOutage: null,
    currentOutageInterval: null,
    totalOutageMinutesToday,
  };
}

export interface TimelineBlock {
  startMin: number;
  endMin: number;
  startLabel: string;
  endLabel: string;
  type: 'on' | 'planned' | 'emergency';
}

export function build24HourSegments(schedule: DayQueueSchedule | undefined): TimelineBlock[] {
  const intervals = schedule?.intervals ?? [];
  const outageType = schedule?.status === 'emergency' ? 'emergency' : 'planned';

  if (!schedule || schedule.status === 'cancelled' || intervals.length === 0) {
    return [
      {
        startMin: 0,
        endMin: 1440,
        startLabel: '00:00',
        endLabel: '24:00',
        type: 'on',
      },
    ];
  }

  const blocks: TimelineBlock[] = [];
  let cursor = 0;

  for (const iv of intervals) {
    const s = timeToMinutes(iv.start);
    const e = timeToMinutes(iv.end);
    if (s > cursor) {
      blocks.push({
        startMin: cursor,
        endMin: s,
        startLabel: minutesToTimeLabel(cursor),
        endLabel: iv.start,
        type: 'on',
      });
    }
    blocks.push({
      startMin: s,
      endMin: e,
      startLabel: iv.start,
      endLabel: iv.end,
      type: outageType,
    });
    cursor = Math.max(cursor, e);
  }

  if (cursor < 1440) {
    blocks.push({
      startMin: cursor,
      endMin: 1440,
      startLabel: minutesToTimeLabel(cursor),
      endLabel: '24:00',
      type: 'on',
    });
  }

  return blocks;
}

function minutesToTimeLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
