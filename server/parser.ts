import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type {
  NormalizedScheduleUpdate,
  OutageStatusType,
  QueueScheduleBlock,
  TimeInterval,
} from '../src/types/outage.js';

const KYIV_TZ = 'Europe/Kyiv';

export function getKyivDateString(offsetDays = 0, baseDate = new Date()): string {
  const shifted = new Date(baseDate.getTime() + offsetDays * 86_400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KYIV_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(shifted);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

const UKRAINIAN_MONTHS: Record<string, number> = {
  січня: 1,
  січень: 1,
  лютого: 2,
  лютий: 2,
  березня: 3,
  березень: 3,
  квітня: 4,
  квітень: 4,
  травня: 5,
  травень: 5,
  червня: 6,
  червень: 6,
  липня: 7,
  липень: 7,
  серпня: 8,
  серпень: 8,
  вересня: 9,
  вересень: 9,
  жовтня: 10,
  жовтень: 10,
  листопада: 11,
  листопад: 11,
  грудня: 12,
  грудень: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function normalizeTimeToken(raw: string): string | null {
  const clean = raw.trim().replace('.', ':');
  const match = /^(\d{1,2}):(\d{2})$/.exec(clean);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 24 || m < 0 || m > 59) return null;
  if (h === 24 && m > 0) return null;
  return `${pad2(h)}:${pad2(m)}`;
}

export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

export function mergeIntervals(intervals: TimeInterval[]): TimeInterval[] {
  if (intervals.length === 0) return [];
  const valid = intervals
    .map((iv) => ({
      start: iv.start,
      end: iv.end === '00:00' ? '24:00' : iv.end,
    }))
    .filter((iv) => timeToMinutes(iv.end) > timeToMinutes(iv.start))
    .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

  const merged: TimeInterval[] = [];
  for (const iv of valid) {
    const last = merged[merged.length - 1];
    if (!last || timeToMinutes(iv.start) > timeToMinutes(last.end)) {
      merged.push({ ...iv });
    } else if (timeToMinutes(iv.end) > timeToMinutes(last.end)) {
      last.end = iv.end;
    }
  }
  return merged;
}

export function extractIntervalsFromText(text: string): TimeInterval[] {
  const intervals: TimeInterval[] = [];
  // Matches: "08:00-12:00", "08:00 – 12:00", "з 14:00 до 18:30", "від 06.00 по 09.30"
  const regex =
    /(?:(?:з|від)\s*)?(\d{1,2}[:.]\d{2})\s*(?:-|–|—|до|по)\s*(\d{1,2}[:.]\d{2})/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const start = normalizeTimeToken(match[1]);
    const end = normalizeTimeToken(match[2]);
    if (start && end) {
      intervals.push({ start, end });
    }
  }
  return mergeIntervals(intervals);
}

export function detectDateFromText(text: string, fallbackIso?: string): string {
  const lower = text.toLowerCase();
  const baseDate = fallbackIso ? new Date(fallbackIso) : new Date();

  if (/(?:^|[\s(«"])завтра(?=$|[\s,.;:!?)»"])/i.test(lower)) {
    return getKyivDateString(1, baseDate);
  }
  if (/(?:^|[\s(«"])післязавтра(?=$|[\s,.;:!?)»"])/i.test(lower)) {
    return getKyivDateString(2, baseDate);
  }
  if (/(?:^|[\s(«"])сьогодні(?=$|[\s,.;:!?)»"])/i.test(lower)) {
    return getKyivDateString(0, baseDate);
  }

  // ISO YYYY-MM-DD
  const isoDate = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(lower);
  if (isoDate) {
    return `${isoDate[1]}-${isoDate[2]}-${isoDate[3]}`;
  }

  // DD.MM.YYYY or DD.MM (require 2-digit month 01-12 if no year, avoiding queue numbers like 1.1 or 2.2)
  const numericDateRegex = /\b(\d{1,2})[./](\d{2})(?:[./](\d{2,4}))?\b/g;
  let numericDate: RegExpExecArray | null;
  while ((numericDate = numericDateRegex.exec(lower)) !== null) {
    const prefix = lower.slice(Math.max(0, numericDate.index - 15), numericDate.index);
    if (/(?:черга|черги|група|групи|підчерга)\s*$/i.test(prefix)) {
      continue;
    }
    const day = Number(numericDate[1]);
    const month = Number(numericDate[2]);
    const rawYear = numericDate[3];
    const currentYear = Number(getKyivDateString(0, baseDate).slice(0, 4));
    const year = rawYear
      ? rawYear.length === 2
        ? 2000 + Number(rawYear)
        : Number(rawYear)
      : currentYear;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // "9 грудня" or "10 січня 2026"
  const monthNamesPattern = Object.keys(UKRAINIAN_MONTHS).join('|');
  const wordDate = new RegExp(
    `(?:^|[\\s(«"])(\\d{1,2})\\s+(${monthNamesPattern})(?:\\s+(\\d{4}))?(?=$|[\\s,.;:!?)»"])`,
    'i'
  ).exec(lower);
  if (wordDate) {
    const day = Number(wordDate[1]);
    const month = UKRAINIAN_MONTHS[wordDate[2].toLowerCase()];
    const currentYear = Number(getKyivDateString(0, baseDate).slice(0, 4));
    const year = wordDate[3] ? Number(wordDate[3]) : currentYear;
    if (month && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  return getKyivDateString(0, baseDate);
}

export function detectStatus(text: string): OutageStatusType {
  const lower = text.toLowerCase();
  if (
    /(екстрені|екстрених|екстренн|аварійні|аварійних|аварійн[аоу]\s+ситуац|графік(и|ів)?\s+аварійних|(?:^|[\s(«"])с?гав(?=$|[\s,.;:!?)»"])|екстрене\s+відключення|аварійне\s+знеструмлення)/i.test(
      lower
    )
  ) {
    return 'emergency';
  }
  if (
    /(скасован|відмін|відбій\s+відключень|без\s+відключень|відключень\s+не\s+прогнозується|світло\s+не\s+вимикатимуть)/i.test(
      lower
    )
  ) {
    return 'cancelled';
  }
  return 'planned';
}

function expandQueueLabel(rawQueue: string): string[] {
  const clean = rawQueue.trim();
  if (/^\d+\.\d+$/.test(clean)) {
    return [clean];
  }
  if (/^[1-6]$/.test(clean)) {
    return [`${clean}.1`, `${clean}.2`];
  }
  return [clean];
}

export function parseScheduleWithRegex(
  rawText: string,
  defaults: {
    region?: string;
    operator?: string;
    publishedAt?: string;
    customRegex?: string;
    keywords?: string[];
  } = {}
): { isRelevant: boolean; parsed: NormalizedScheduleUpdate | null } {
  const text = rawText.trim();
  if (!text) return { isRelevant: false, parsed: null };

  const lower = text.toLowerCase();
  const baseKeywords = [
    'відключен',
    'графік',
    'черг',
    'груп',
    'знеструмлен',
    'світл',
    'стабілізаційн',
    'гпв',
    'гав',
    'сгав',
    'екстрені',
    'аварійн',
    ...(defaults.keywords ?? []),
  ];

  const hasKeyword = baseKeywords.some((kw) => lower.includes(kw.toLowerCase()));
  const intervalsGlobal = extractIntervalsFromText(text);
  const hasQueueMention = /(?:черга|черги|черг|група|групи|підчерга|\b[1-6]\.[12]\b)/i.test(
    text
  );

  if (!hasKeyword && intervalsGlobal.length === 0 && !hasQueueMention) {
    return { isRelevant: false, parsed: null };
  }

  const date = detectDateFromText(text, defaults.publishedAt);
  const status = detectStatus(text);
  const region = detectRegionFromText(text) ?? defaults.region ?? 'Київ';
  const operator = defaults.operator ?? detectOperatorFromText(text, region);

  const queueMap = new Map<string, TimeInterval[]>();

  // Check custom regex if configured in channel rules
  if (defaults.customRegex) {
    try {
      const re = new RegExp(defaults.customRegex, 'gmi');
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        if (m[1] && m[2]) {
          const qs = expandQueueLabel(m[1]);
          const ivs = extractIntervalsFromText(m[2]);
          for (const q of qs) {
            queueMap.set(q, mergeIntervals([...(queueMap.get(q) ?? []), ...ivs]));
          }
        }
      }
    } catch {
      // Ignore invalid user regex safely
    }
  }

  // Parse line-by-line for queue schedules
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Match patterns like:
    // "Черга 1.1: 08:00-12:00, 16:00-20:00"
    // "1.2 - з 10:00 до 14:00"
    // "▪️ Група 2: 09:00-13:00"
    // "Черги 1.1, 2.2: 14:00-18:00"
    const subQueueMatches = [...trimmed.matchAll(/\b([1-6]\.[12])\b/g)].map((m) => m[1]);
    const wholeQueueMatch =
      /(?:черга|черги|група|групи|підчерга)\s*([1-6](?:\s*[,таі]+\s*[1-6])*)/i.exec(
        trimmed
      ) || /^[▪️•🔹⚡🔴🟢🟡\-\s]*([1-6])\s*(?:черга|група)(?=$|[\s:.,-])/i.exec(trimmed);

    const lineIntervals = extractIntervalsFromText(trimmed);
    const lineNoOutage = /(?:без\s+відключень|світло\s+буде\s+весь\s+день|не\s+вимикатимуть)/i.test(
      trimmed
    );

    let targets: string[] = [];
    if (subQueueMatches.length > 0) {
      targets = subQueueMatches;
    } else if (wholeQueueMatch) {
      const nums = wholeQueueMatch[1].match(/[1-6]/g) ?? [];
      targets = nums.flatMap((n) => expandQueueLabel(n));
    }

    if (targets.length > 0 && (lineIntervals.length > 0 || lineNoOutage)) {
      for (const q of targets) {
        if (lineNoOutage && lineIntervals.length === 0) {
          if (!queueMap.has(q)) queueMap.set(q, []);
        } else {
          queueMap.set(q, mergeIntervals([...(queueMap.get(q) ?? []), ...lineIntervals]));
        }
      }
    }
  }

  // If cancellation or emergency applies globally without per-queue breakdown
  if (queueMap.size === 0 && (status === 'cancelled' || status === 'emergency')) {
    queueMap.set('all', status === 'cancelled' ? [] : intervalsGlobal);
  } else if (queueMap.size === 0 && intervalsGlobal.length > 0) {
    // Check if post mentions queues globally
    const globalQueues = [...text.matchAll(/\b([1-6]\.[12])\b/g)].map((m) => m[1]);
    if (globalQueues.length > 0) {
      for (const q of globalQueues) {
        queueMap.set(q, intervalsGlobal);
      }
    } else {
      queueMap.set('all', intervalsGlobal);
    }
  }

  if (queueMap.size === 0 && status === 'planned') {
    return { isRelevant: hasKeyword, parsed: null };
  }

  const queues: QueueScheduleBlock[] = [...queueMap.entries()].map(([queue, intervals]) => ({
    queue,
    intervals,
  }));

  const supersedesPrevious =
    status === 'cancelled' ||
    status === 'emergency' ||
    queueMap.size >= 4 ||
    /(оновлен|зміни\s+в\s+графік|актуальний\s+графік|уточнен)/i.test(lower);

  const summary = buildSummary(date, status, queues);

  return {
    isRelevant: true,
    parsed: {
      date,
      region,
      operator,
      status,
      queues,
      summary,
      parserMethod: 'regex',
      confidence: queueMap.size > 0 ? 0.88 : 0.65,
      supersedesPrevious,
    },
  };
}

function buildSummary(
  date: string,
  status: OutageStatusType,
  queues: QueueScheduleBlock[]
): string {
  if (status === 'cancelled') {
    return `Графіки відключень на ${date} скасовано.`;
  }
  if (status === 'emergency') {
    return `Екстрені (аварійні) відключення на ${date}.`;
  }
  const count = queues.filter((q) => q.queue !== 'all').length;
  if (count > 0) {
    return `Плановий графік на ${date} для ${count} черг(и).`;
  }
  return `Оновлення графіка відключень на ${date}.`;
}

export function detectAllRegionsFromText(text: string): string[] {
  const lower = text.toLowerCase();
  const matched: string[] = [];
  const add = (r: string) => {
    if (!matched.includes(r)) matched.push(r);
  };

  if (lower.includes('київськ') || lower.includes('київщин') || lower.includes('біла церква') || lower.includes('бровар') || lower.includes('ірпінь') || lower.includes('бориспіль')) {
    add('Київська обл. (Біла Церква, Бровари, Бориспіль)');
  }
  if (/(?:^|[\s(«"])київ(?!ськ)|києві|києва/i.test(lower)) add('Київ');
  if (lower.includes('львів')) add('Львів (Львівська обл.)');
  if (lower.includes('одес') || lower.includes('одещ')) add('Одеса (Одеська обл.)');
  if (lower.includes('кривий ріг') || lower.includes('криворіж')) add('Кривий Ріг (Дніпропетровська обл.)');
  if (lower.includes('дніпр')) add('Дніпро (Дніпропетровська обл.)');
  if (lower.includes('харків')) add('Харків (Харківська обл.)');
  if (lower.includes('вінниц') || lower.includes('віннич')) add('Вінниця (Вінницька обл.)');
  if (lower.includes('кременчу')) add('Кременчук (Полтавська обл.)');
  if (lower.includes('полтав')) add('Полтава (Полтавська обл.)');
  if (lower.includes('черкас') || lower.includes('черкащ')) add('Черкаси (Черкаська обл.)');
  if (lower.includes('черніг')) add('Чернігів (Чернігівська обл.)');
  if (lower.includes('чернів')) add('Чернівці (Чернівецька обл.)');
  if (lower.includes('житомир')) add('Житомир (Житомирська обл.)');
  if (lower.includes('запоріж')) add('Запоріжжя (Запорізька обл.)');
  if (lower.includes('івано-франків') || lower.includes('прикарпат')) add('Івано-Франківськ (Івано-Франківська обл.)');
  if (lower.includes('кропивни') || lower.includes('кіровоград')) add('Кропивницький (Кіровоградська обл.)');
  if (lower.includes('луцьк') || lower.includes('волин')) add('Луцьк (Волинська обл.)');
  if (lower.includes('миколаїв')) add('Миколаїв (Миколаївська обл.)');
  if (lower.includes('рівн')) add('Рівне (Рівненська обл.)');
  if (lower.includes('сум')) add('Суми (Сумська обл.)');
  if (lower.includes('тернопіл')) add('Тернопіль (Тернопільська обл.)');
  if (lower.includes('ужгород') || lower.includes('закарпат')) add('Ужгород (Закарпатська обл.)');
  if (lower.includes('херсон')) add('Херсон (Херсонська обл.)');
  if (lower.includes('хмельниц') || lower.includes('хмельнич')) add('Хмельницький (Хмельницька обл.)');
  if (lower.includes('донец') || lower.includes('донеч') || lower.includes('краматор') || lower.includes('слов’янськ') || lower.includes("слов'янськ")) {
    add('Краматорськ / Донецька обл.');
  }
  if (lower.includes('луган')) add('Луганська обл.');

  return matched;
}

function detectRegionFromText(text: string): string | null {
  const all = detectAllRegionsFromText(text);
  return all[0] ?? null;
}

function detectOperatorFromText(text: string, region: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('yasno')) return 'YASNO / ДТЕК';
  if (lower.includes('дтек')) return region === 'Київ' ? 'ДТЕК Київські електромережі' : 'ДТЕК';
  if (lower.includes('львівобленерго')) return 'ПрАТ «Львівобленерго»';
  if (lower.includes('харківобленерго')) return 'АТ «Харківобленерго»';
  if (lower.includes('полтаваобленерго')) return 'АТ «Полтаваобленерго»';
  if (lower.includes('вінницяобленерго')) return 'АТ «Вінницяобленерго»';
  if (lower.includes('черкасиобленерго')) return 'ПАТ «Черкасиобленерго»';
  if (lower.includes('запоріжжяобленерго')) return 'ПАТ «Запоріжжяобленерго»';
  if (lower.includes('прикарпаттяобленерго')) return 'АТ «Прикарпаттяобленерго»';
  if (lower.includes('укренерго')) return 'НЕК Укренерго';
  return 'Обленерго';
}

export async function parseScheduleWithGemini(
  rawText: string,
  defaults: {
    region?: string;
    operator?: string;
    publishedAt?: string;
  } = {}
): Promise<NormalizedScheduleUpdate> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY не налаштовано на сервері.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const referenceDate = getKyivDateString(0, defaults.publishedAt ? new Date(defaults.publishedAt) : new Date());

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Проаналізуй повідомлення з Telegram-каналу щодо відключень електроенергії в Україні та поверни структурований JSON.
Опорна поточна дата (сьогодні у Києві): ${referenceDate}.
Регіон за замовчуванням: ${defaults.region ?? 'Київ'}.
Оператор за замовчуванням: ${defaults.operator ?? 'Обленерго'}.

Правила:
- date: формат YYYY-MM-DD (якщо "завтра", додай 1 день до ${referenceDate}; якщо "сьогодні" або дата не вказана, використай ${referenceDate}).
- status: "planned" (погодинні/стабілізаційні/планові), "emergency" (екстрені/аварійні/ГАВ) або "cancelled" (скасування/відбій графіків/без відключень).
- queues: масив об'єктів { queue, intervals }. Якщо вказана ціла черга (наприклад "1 черга" або "група 2"), розклади її на підчерги "1.1" та "1.2" (або "2.1", "2.2"), якщо підчерги не розрізнені. Якщо повідомлення стосується всіх черг (наприклад, загальне скасування або екстрене відключення), використай queue: "all".
- intervals: час у форматі "HH:MM" (кінець доби позначай як "24:00").
- supersedesPrevious: true, якщо це оновлення, зміна графіка, екстрене введення або скасування попередніх графіків.

Текст повідомлення:
"""
${rawText}
"""`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          date: { type: Type.STRING, description: 'Дата у форматі YYYY-MM-DD' },
          region: { type: Type.STRING, description: 'Назва регіону або міста' },
          operator: { type: Type.STRING, description: 'Назва обленерго або оператора' },
          status: {
            type: Type.STRING,
            description: 'planned | emergency | cancelled',
          },
          supersedesPrevious: {
            type: Type.BOOLEAN,
            description: 'Чи перезаписує попередні графіки за цей день',
          },
          summary: {
            type: Type.STRING,
            description: 'Короткий опис українською (1 речення)',
          },
          queues: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                queue: {
                  type: Type.STRING,
                  description: 'Номер черги/підчерги, напр. 1.1, 2.2 або all',
                },
                intervals: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      start: { type: Type.STRING, description: 'Початок HH:MM' },
                      end: { type: Type.STRING, description: 'Кінець HH:MM' },
                    },
                    required: ['start', 'end'],
                  },
                },
              },
              required: ['queue', 'intervals'],
            },
          },
        },
        required: ['date', 'region', 'operator', 'status', 'supersedesPrevious', 'summary', 'queues'],
      },
    },
  });

  const rawJson = (response.text ?? '{}').trim();
  const data = JSON.parse(rawJson) as {
    date?: string;
    region?: string;
    operator?: string;
    status?: string;
    supersedesPrevious?: boolean;
    summary?: string;
    queues?: Array<{ queue: string; intervals: Array<{ start: string; end: string }> }>;
  };

  const validStatus: OutageStatusType =
    data.status === 'emergency' || data.status === 'cancelled' ? data.status : 'planned';

  const normalizedQueues: QueueScheduleBlock[] = (data.queues ?? []).map((q) => ({
    queue: String(q.queue || 'all').trim(),
    intervals: mergeIntervals(
      (q.intervals ?? [])
        .map((iv) => ({
          start: normalizeTimeToken(iv.start) ?? '00:00',
          end: normalizeTimeToken(iv.end) ?? '00:00',
        }))
        .filter((iv) => timeToMinutes(iv.end) > timeToMinutes(iv.start))
    ),
  }));

  return {
    date: data.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date) ? data.date : referenceDate,
    region: data.region || defaults.region || 'Київ',
    operator: data.operator || defaults.operator || 'Обленерго',
    status: validStatus,
    queues: normalizedQueues,
    summary: data.summary || buildSummary(data.date || referenceDate, validStatus, normalizedQueues),
    parserMethod: 'gemini',
    confidence: 0.96,
    supersedesPrevious: Boolean(data.supersedesPrevious),
  };
}

export async function parseMessageHybrid(
  rawText: string,
  options: {
    mode?: 'regex' | 'gemini' | 'hybrid';
    region?: string;
    operator?: string;
    publishedAt?: string;
    customRegex?: string;
    keywords?: string[];
  } = {}
): Promise<{ isRelevant: boolean; parsed: NormalizedScheduleUpdate | null; error?: string }> {
  const mode = options.mode ?? 'hybrid';

  if (mode === 'regex') {
    return parseScheduleWithRegex(rawText, options);
  }

  if (mode === 'gemini') {
    const parsed = await parseScheduleWithGemini(rawText, options);
    return { isRelevant: true, parsed };
  }

  // Hybrid: run fast deterministic regex first; if complex or low-confidence & GEMINI_API_KEY is available, enrich via Gemini
  const regexRes = parseScheduleWithRegex(rawText, options);
  const hasKey = Boolean(process.env.GEMINI_API_KEY);

  if (
    hasKey &&
    (!regexRes.parsed ||
      (regexRes.isRelevant && regexRes.parsed.queues.every((q) => q.queue === 'all' && q.intervals.length === 0) && regexRes.parsed.status === 'planned'))
  ) {
    try {
      const geminiParsed = await parseScheduleWithGemini(rawText, options);
      return {
        isRelevant: true,
        parsed: { ...geminiParsed, parserMethod: 'hybrid' },
      };
    } catch (err) {
      return {
        ...regexRes,
        error: err instanceof Error ? err.message : 'Gemini fallback error',
      };
    }
  }

  return regexRes;
}
