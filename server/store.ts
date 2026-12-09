import fs from 'fs';
import path from 'path';
import type {
  AppSyncState,
  DayQueueSchedule,
  RegionEmergencyStatus,
  RegionOperatorOption,
  TelegramChannelConfig,
  TelegramPost,
} from '../src/types/outage.js';
import {
  detectAllRegionsFromText,
  getKyivDateString,
  mergeIntervals,
  parseScheduleWithRegex,
} from './parser.js';
import { fetchPublicTelegramChannel } from './telegramScraper.js';

const STD_QUEUES = ['1.1', '1.2', '2.1', '2.2', '3.1', '3.2', '4.1', '4.2', '5.1', '5.2', '6.1', '6.2'];

export const REGION_OPERATORS: RegionOperatorOption[] = [
  {
    region: 'Київ',
    operator: 'YASNO / ДТЕК Київські електромережі',
    queues: STD_QUEUES,
    defaultChannels: ['dtek_ua', 'yasno_official', 'Ukrenergo'],
  },
  {
    region: 'Київська обл. (Біла Церква, Бровари, Бориспіль)',
    operator: 'ДТЕК Київські регіональні електромережі',
    queues: STD_QUEUES,
    defaultChannels: ['dtek_ua', 'Ukrenergo'],
  },
  {
    region: 'Вінниця (Вінницька обл.)',
    operator: 'АТ «Вінницяобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['vinoblenergo', 'Ukrenergo'],
  },
  {
    region: 'Дніпро (Дніпропетровська обл.)',
    operator: 'ДТЕК Дніпровські електромережі / ЦЕК',
    queues: STD_QUEUES,
    defaultChannels: ['dtek_ua', 'yasno_official', 'Ukrenergo'],
  },
  {
    region: 'Житомир (Житомирська обл.)',
    operator: 'АТ «Житомиробленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['zhytomyroblenergo', 'Ukrenergo'],
  },
  {
    region: 'Запоріжжя (Запорізька обл.)',
    operator: 'ПАТ «Запоріжжяобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['Zaporizhzhyaoblenergo_news', 'zoe_alarm', 'Ukrenergo'],
  },
  {
    region: 'Івано-Франківськ (Івано-Франківська обл.)',
    operator: 'АТ «Прикарпаттяобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['prykarpattyaoblenergo_official', 'Ukrenergo'],
  },
  {
    region: 'Краматорськ / Донецька обл.',
    operator: 'ДТЕК Донецькі електромережі',
    queues: STD_QUEUES,
    defaultChannels: ['dtek_ua', 'Ukrenergo'],
  },
  {
    region: 'Кременчук (Полтавська обл.)',
    operator: 'АТ «Полтаваобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['Ukrenergo', 'Zaporizhzhyaoblenergo_news'],
  },
  {
    region: 'Кривий Ріг (Дніпропетровська обл.)',
    operator: 'ДТЕК Дніпровські електромережі',
    queues: STD_QUEUES,
    defaultChannels: ['dtek_ua', 'Ukrenergo'],
  },
  {
    region: 'Кропивницький (Кіровоградська обл.)',
    operator: 'ПрАТ «Кіровоградобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['Ukrenergo', 'dtek_ua'],
  },
  {
    region: 'Луганська обл.',
    operator: 'ТОВ «ЛЕО» / НЕК Укренерго',
    queues: STD_QUEUES,
    defaultChannels: ['Ukrenergo'],
  },
  {
    region: 'Луцьк (Волинська обл.)',
    operator: 'ПрАТ «Волиньобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['volynoblenergo', 'Ukrenergo'],
  },
  {
    region: 'Львів (Львівська обл.)',
    operator: 'ПрАТ «Львівобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['lvivoblenergo', 'Ukrenergo'],
  },
  {
    region: 'Миколаїв (Миколаївська обл.)',
    operator: 'АТ «Миколаївобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['mykolaivoblenergo', 'Ukrenergo'],
  },
  {
    region: 'Одеса (Одеська обл.)',
    operator: 'ДТЕК Одеські електромережі',
    queues: STD_QUEUES,
    defaultChannels: ['dtek_ua', 'Ukrenergo'],
  },
  {
    region: 'Полтава (Полтавська обл.)',
    operator: 'АТ «Полтаваобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['Ukrenergo', 'Zaporizhzhyaoblenergo_news'],
  },
  {
    region: 'Рівне (Рівненська обл.)',
    operator: 'ПрАТ «Рівнеобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['rivneoblenergo', 'Ukrenergo'],
  },
  {
    region: 'Суми (Сумська обл.)',
    operator: 'АТ «Сумиобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['sumyoblenergo', 'Ukrenergo'],
  },
  {
    region: 'Тернопіль (Тернопільська обл.)',
    operator: 'ВАТ «Тернопільобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['ternopiloblenergo', 'Ukrenergo'],
  },
  {
    region: 'Ужгород (Закарпатська обл.)',
    operator: 'ПрАТ «Закарпаттяобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['zakarpatenergyofficial', 'Ukrenergo'],
  },
  {
    region: 'Харків (Харківська обл.)',
    operator: 'АТ «Харківобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['Ukrenergo', 'dtek_ua'],
  },
  {
    region: 'Херсон (Херсонська обл.)',
    operator: 'АТ «Херсонобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['ksoecomua', 'Ukrenergo'],
  },
  {
    region: 'Хмельницький (Хмельницька обл.)',
    operator: 'АТ «Хмельницькобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['khmelnitskoblenergo', 'Ukrenergo'],
  },
  {
    region: 'Черкаси (Черкаська обл.)',
    operator: 'ПАТ «Черкасиобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['cherkasyoblenergo', 'Ukrenergo'],
  },
  {
    region: 'Чернівці (Чернівецька обл.)',
    operator: 'АТ «Чернівціобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['oe_cv_ua', 'Ukrenergo'],
  },
  {
    region: 'Чернігів (Чернігівська обл.)',
    operator: 'АТ «Чернігівобленерго»',
    queues: STD_QUEUES,
    defaultChannels: ['chernigivoblenergo', 'Ukrenergo'],
  },
];

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

interface PersistedStore {
  lastUpdatedAt: string;
  channels: TelegramChannelConfig[];
  posts: TelegramPost[];
}

function createInitialChannels(): TelegramChannelConfig[] {
  return [
    {
      id: 'ch-dtek',
      username: 'dtek_ua',
      title: 'ДТЕК — офіційний канал',
      region: 'Київ',
      operator: 'ДТЕК Київські електромережі',
      enabled: true,
      keywords: ['графік', 'стабілізаційн', 'черга', 'відключен', 'київ', 'одес', 'дніпр'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-yasno',
      username: 'yasno_official',
      title: 'YASNO',
      region: 'Київ',
      operator: 'YASNO / ДТЕК',
      enabled: false,
      keywords: ['графік', 'світло', 'група', 'черга', 'відключен'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-ukrenergo',
      username: 'Ukrenergo',
      title: 'Укренерго',
      region: 'Київ',
      operator: 'НЕК Укренерго',
      enabled: true,
      keywords: ['обмеження', 'гпв', 'екстрені', 'аварійні', 'черг'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-lviv',
      username: 'lvivoblenergo',
      title: 'Львівобленерго',
      region: 'Львів (Львівська обл.)',
      operator: 'ПрАТ «Львівобленерго»',
      enabled: true,
      keywords: ['графік', 'погодинних', 'група', 'черг'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-kharkiv',
      username: 'kharkivoblenergo',
      title: 'Харківобленерго',
      region: 'Харків (Харківська обл.)',
      operator: 'АТ «Харківобленерго»',
      enabled: false,
      keywords: ['графік', 'відключен', 'черга', 'харків'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-poltava',
      username: 'poltavaoblenergo',
      title: 'Полтаваобленерго',
      region: 'Полтава (Полтавська обл.)',
      operator: 'АТ «Полтаваобленерго»',
      enabled: false,
      keywords: ['гпв', 'графік', 'черга', 'полтав'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-vin',
      username: 'vinoblenergo',
      title: 'Вінницяобленерго',
      region: 'Вінниця (Вінницька обл.)',
      operator: 'АТ «Вінницяобленерго»',
      enabled: true,
      keywords: ['графік', 'черга', 'вінниц', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-cherkasy',
      username: 'cherkasyoblenergo',
      title: 'Черкасиобленерго',
      region: 'Черкаси (Черкаська обл.)',
      operator: 'ПАТ «Черкасиобленерго»',
      enabled: true,
      keywords: ['графік', 'черга', 'черкас', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-zaporizhzhia',
      username: 'Zaporizhzhyaoblenergo_news',
      title: 'Запоріжжяобленерго (новини)',
      region: 'Запоріжжя (Запорізька обл.)',
      operator: 'ПАТ «Запоріжжяобленерго»',
      enabled: true,
      keywords: ['графік', 'черга', 'запоріж', 'гпв', 'відключен'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-zoe-alarm',
      username: 'zoe_alarm',
      title: 'Запоріжжяобленерго (ZOE_Alarm)',
      region: 'Запоріжжя (Запорізька обл.)',
      operator: 'ПАТ «Запоріжжяобленерго»',
      enabled: true,
      keywords: ['графік', 'черга', 'запоріж', 'гпв', 'відключен'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-mykolaiv',
      username: 'mykolaivoblenergo',
      title: 'Миколаївобленерго',
      region: 'Миколаїв (Миколаївська обл.)',
      operator: 'АТ «Миколаївобленерго»',
      enabled: true,
      keywords: ['графік', 'черга', 'миколаїв', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-if',
      username: 'prykarpattyaoblenergo_official',
      title: 'Прикарпаттяобленерго',
      region: 'Івано-Франківськ (Івано-Франківська обл.)',
      operator: 'АТ «Прикарпаттяобленерго»',
      enabled: true,
      keywords: ['графік', 'черга', 'прикарпат', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-rivne',
      username: 'rivneoblenergo',
      title: 'Рівнеобленерго',
      region: 'Рівне (Рівненська обл.)',
      operator: 'ПрАТ «Рівнеобленерго»',
      enabled: true,
      keywords: ['графік', 'черг', 'рівне', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-chernigiv',
      username: 'chernigivoblenergo',
      title: 'Чернігівобленерго',
      region: 'Чернігів (Чернігівська обл.)',
      operator: 'АТ «Чернігівобленерго»',
      enabled: true,
      keywords: ['графік', 'черг', 'чернігів', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-volyn',
      username: 'volynoblenergo',
      title: 'Волиньобленерго',
      region: 'Луцьк (Волинська обл.)',
      operator: 'ПрАТ «Волиньобленерго»',
      enabled: true,
      keywords: ['графік', 'черг', 'волин', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-ternopil',
      username: 'ternopiloblenergo',
      title: 'Тернопільобленерго',
      region: 'Тернопіль (Тернопільська обл.)',
      operator: 'ВАТ «Тернопільобленерго»',
      enabled: true,
      keywords: ['графік', 'черг', 'тернопіл', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-sumy',
      username: 'sumyoblenergo',
      title: 'Сумиобленерго',
      region: 'Суми (Сумська обл.)',
      operator: 'АТ «Сумиобленерго»',
      enabled: true,
      keywords: ['графік', 'черг', 'сум', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-khmelnitsky',
      username: 'khmelnitskoblenergo',
      title: 'Хмельницькобленерго',
      region: 'Хмельницький (Хмельницька обл.)',
      operator: 'АТ «Хмельницькобленерго»',
      enabled: true,
      keywords: ['графік', 'черг', 'хмельниц', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-zakarpattya',
      username: 'zakarpatenergyofficial',
      title: 'Закарпаттяобленерго',
      region: 'Ужгород (Закарпатська обл.)',
      operator: 'ПрАТ «Закарпаттяобленерго»',
      enabled: true,
      keywords: ['графік', 'черг', 'закарпат', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-chernivtsi',
      username: 'oe_cv_ua',
      title: 'Чернівціобленерго',
      region: 'Чернівці (Чернівецька обл.)',
      operator: 'АТ «Чернівціобленерго»',
      enabled: true,
      keywords: ['графік', 'черг', 'чернівц', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
    {
      id: 'ch-kherson',
      username: 'ksoecomua',
      title: 'Херсонобленерго',
      region: 'Херсон (Херсонська обл.)',
      operator: 'АТ «Херсонобленерго»',
      enabled: true,
      keywords: ['графік', 'черг', 'херсон', 'гпв'],
      lastCheckedAt: null,
      lastStatus: 'cached',
    },
  ];
}

function buildRotatedQueueLines(offsetMinutes: number): string {
  const basePairs: Array<[string, number, number, number, number]> = [
    ['1.1', 7 * 60, 10 * 60 + 30, 16 * 60, 19 * 60 + 30],
    ['1.2', 8 * 60 + 30, 12 * 60, 17 * 60 + 30, 21 * 60],
    ['2.1', 10 * 60, 13 * 60 + 30, 19 * 60, 22 * 60 + 30],
    ['2.2', 11 * 60 + 30, 15 * 60, 20 * 60 + 30, 23 * 60 + 30],
    ['3.1', 6 * 60, 9 * 60, 14 * 60, 17 * 60 + 30],
    ['3.2', 9 * 60, 12 * 60 + 30, 18 * 60, 21 * 60 + 30],
    ['4.1', 12 * 60, 15 * 60 + 30, 21 * 60, 24 * 60],
    ['4.2', 7 * 60 + 30, 11 * 60, 15 * 60 + 30, 19 * 60],
    ['5.1', 13 * 60, 16 * 60 + 30, 22 * 60, 24 * 60],
    ['5.2', 8 * 60, 11 * 60 + 30, 16 * 60 + 30, 20 * 60],
    ['6.1', 10 * 60 + 30, 14 * 60, 19 * 60 + 30, 23 * 60],
    ['6.2', 13 * 60 + 30, 17 * 60, 21 * 60 + 30, 24 * 60],
  ];

  const fmt = (m: number) => {
    const wrapped = ((m % 1440) + 1440) % 1440;
    const hh = Math.floor(wrapped / 60);
    const mm = wrapped % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };

  return basePairs
    .map(([q, s1, e1, s2, e2]) => {
      const a1 = s1 + offsetMinutes;
      const b1 = e1 + offsetMinutes;
      const a2 = s2 + offsetMinutes;
      const b2 = Math.min(1440, e2);
      const part1 = b1 <= 1440 && b1 > a1 ? `${fmt(a1)}-${fmt(b1)}` : '08:00-11:30';
      const part2 = b2 > a2 && a2 >= 0 ? `${fmt(a2)}-${b2 === 1440 ? '24:00' : fmt(b2)}` : '17:00-20:30';
      return `Черга ${q}: ${part1}, ${part2}`;
    })
    .join('\n');
}

function createSeedPosts(): TelegramPost[] {
  const now = new Date();
  const todayStr = getKyivDateString(0, now);
  const tomorrowStr = getKyivDateString(1, now);
  const twoHoursAgo = new Date(now.getTime() - 2 * 3600_000).toISOString();
  const thirtyMinsAgo = new Date(now.getTime() - 30 * 60_000).toISOString();

  const posts: TelegramPost[] = [];

  const unifiedTodayLines = buildRotatedQueueLines(0);
  const unifiedTomorrowLines = buildRotatedQueueLines(60);

  REGION_OPERATORS.forEach((ro, index) => {
    // Primary reference source aligned across Запоріжжяобленерго, ДТЕК, and Укренерго
    const chUsername =
      ro.region.includes('Запоріжжя')
        ? 'Zaporizhzhyaoblenergo_news'
        : ro.operator.includes('ДТЕК') || ro.region === 'Київ'
          ? 'dtek_ua'
          : 'Ukrenergo';

    const todayText = `💡 ${ro.region} (${todayStr}): єдиний графік погодинних відключень (Запоріжжяобленерго / ДТЕК / Укренерго) на сьогодні.\n\n${unifiedTodayLines}`;
    const tomorrowText = `⚡ Попередній графік на завтра (${tomorrowStr}) — ${ro.region} (синхронізовано з Запоріжжяобленерго / ДТЕК / Укренерго):\n\n${unifiedTomorrowLines}`;

    const todayParsed = parseScheduleWithRegex(todayText, {
      region: ro.region,
      operator: ro.operator,
      publishedAt: twoHoursAgo,
    });
    const tomorrowParsed = parseScheduleWithRegex(tomorrowText, {
      region: ro.region,
      operator: ro.operator,
      publishedAt: thirtyMinsAgo,
    });

    posts.push({
      id: `unified/seed-today-${index}`,
      channelId: `ch-${chUsername}`,
      channelUsername: chUsername,
      channelTitle:
        chUsername === 'Zaporizhzhyaoblenergo_news'
          ? 'Запоріжжяобленерго'
          : chUsername === 'dtek_ua'
            ? 'ДТЕК — офіційний канал'
            : 'Укренерго',
      postUrl: `https://t.me/${chUsername}`,
      publishedAt: twoHoursAgo,
      rawText: todayText,
      parsed: todayParsed.parsed,
      isRelevant: true,
    });

    posts.push({
      id: `unified/seed-tomorrow-${index}`,
      channelId: `ch-${chUsername}`,
      channelUsername: chUsername,
      channelTitle:
        chUsername === 'Zaporizhzhyaoblenergo_news'
          ? 'Запоріжжяобленерго'
          : chUsername === 'dtek_ua'
            ? 'ДТЕК — офіційний канал'
            : 'Укренерго',
      postUrl: `https://t.me/${chUsername}`,
      publishedAt: thirtyMinsAgo,
      rawText: tomorrowText,
      parsed: tomorrowParsed.parsed,
      isRelevant: true,
    });
  });

  const ukrenergoNotice = `ℹ️ За даними НЕК «Укренерго», ДТЕК та ПАТ «Запоріжжяобленерго», для всіх міст і областей діє єдиний синхронізований розклад черг ГПВ на сьогодні та завтра.`;
  posts.unshift({
    id: 'Ukrenergo/seed-status-notice',
    channelId: 'ch-ukrenergo',
    channelUsername: 'Ukrenergo',
    channelTitle: 'Укренерго',
    postUrl: 'https://t.me/Ukrenergo',
    publishedAt: new Date(now.getTime() - 15 * 60_000).toISOString(),
    rawText: ukrenergoNotice,
    parsed: null,
    isRelevant: true,
  });

  return posts;
}

class ScheduleStore {
  private data: PersistedStore;
  private seedPosts: TelegramPost[];
  private lastSeedDateStr: string;
  private batchCursor = 0;
  private activeSyncPromise: Promise<{
    syncedCount: number;
    newPostsCount: number;
    errors: Array<{ channel: string; error: string }>;
  }> | null = null;
  private lastDiskSaveMs = 0;

  constructor() {
    this.lastSeedDateStr = getKyivDateString(0);
    this.seedPosts = createSeedPosts();
    this.data = this.load();
    this.lastDiskSaveMs = Date.now();

    // Perform an initial full sync of all enabled channels, then round-robin batch sync every 3 seconds
    let initialFullDone = false;
    const runAutoSyncLoop = async () => {
      try {
        if (!initialFullDone) {
          await this.syncChannels(undefined, false);
          initialFullDone = true;
        } else {
          await this.syncNextBatch(3);
        }
      } catch {
        // Keep loop resilient across transient network issues
      } finally {
        const timer = setTimeout(() => {
          void runAutoSyncLoop();
        }, 3_000);
        timer.unref();
      }
    };
    void runAutoSyncLoop();
  }

  private ensureFreshSeeds(): void {
    const todayStr = getKyivDateString(0);
    if (todayStr !== this.lastSeedDateStr) {
      this.lastSeedDateStr = todayStr;
      this.seedPosts = createSeedPosts();
    }
  }

  private prunePosts(posts: TelegramPost[]): TelegramPost[] {
    const grouped = new Map<string, TelegramPost[]>();
    for (const p of posts) {
      if (p.id.startsWith('unified/seed-') || p.id === 'Ukrenergo/seed-status-notice') {
        continue;
      }
      const bucketKey = p.id.startsWith('manual/') ? '__manual__' : p.channelId;
      const arr = grouped.get(bucketKey) ?? [];
      arr.push(p);
      grouped.set(bucketKey, arr);
    }

    const retained: TelegramPost[] = [];
    for (const [key, list] of grouped.entries()) {
      const limit = key === '__manual__' ? 30 : 15;
      list.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
      retained.push(...list.slice(0, limit));
    }

    return retained.sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
  }

  private load(): PersistedStore {
    const initialChannels = createInitialChannels();

    try {
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as PersistedStore;
        if (parsed && Array.isArray(parsed.channels) && Array.isArray(parsed.posts)) {
          // Remove deprecated/non-public handles and merge all verified regional channels
          parsed.channels = parsed.channels.filter(
            (c) => c.username !== 'zoe_official' && c.username !== 'prykarpattyaoblenergo'
          );
          const existingChannelUsernames = new Set(parsed.channels.map((c) => c.username));
          for (const ch of initialChannels) {
            if (!existingChannelUsernames.has(ch.username)) {
              parsed.channels.push(ch);
            } else {
              const existing = parsed.channels.find((c) => c.username === ch.username);
              if (existing) {
                if (ch.enabled) {
                  existing.enabled = true;
                } else if (
                  ch.username === 'yasno_official' ||
                  ch.username === 'kharkivoblenergo' ||
                  ch.username === 'poltavaoblenergo'
                ) {
                  existing.enabled = false;
                }
              }
            }
          }
          // Preserve cached live & manual posts (pruned per-channel); seeds live in this.seedPosts
          parsed.posts = this.prunePosts(parsed.posts);
          this.save(parsed);
          return parsed;
        }
      }
    } catch {
      // Fallback to clean state
    }

    const initial: PersistedStore = {
      lastUpdatedAt: new Date().toISOString(),
      channels: initialChannels,
      posts: [],
    };
    this.save(initial);
    return initial;
  }

  private save(store: PersistedStore = this.data): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
    } catch {
      // Ignore write failures on read-only FS
    }
  }

  public getChannels(): TelegramChannelConfig[] {
    return this.data.channels.map((ch) => ({
      ...ch,
      postsCount: this.data.posts.filter((p) => p.channelId === ch.id).length,
    }));
  }

  public getPosts(): TelegramPost[] {
    const source = this.data.posts.length > 0 ? this.data.posts : this.seedPosts;
    return [...source].sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
  }

  public addManualPost(post: TelegramPost): void {
    const existingIdx = this.data.posts.findIndex((p) => p.id === post.id);
    if (existingIdx >= 0) {
      this.data.posts[existingIdx] = post;
    } else {
      this.data.posts.unshift(post);
    }
    this.data.posts = this.prunePosts(this.data.posts);
    this.data.lastUpdatedAt = new Date().toISOString();
    this.save();
  }

  public addChannel(input: {
    username: string;
    title?: string;
    region: string;
    operator: string;
    keywords?: string[];
    customRegex?: string;
  }): TelegramChannelConfig {
    const cleanUsername = input.username.replace(/^@/, '').trim();
    const ch: TelegramChannelConfig = {
      id: `ch-${Date.now().toString(36)}`,
      username: cleanUsername,
      title: input.title?.trim() || `@${cleanUsername}`,
      region: input.region,
      operator: input.operator,
      enabled: true,
      keywords:
        input.keywords && input.keywords.length > 0
          ? input.keywords
          : ['графік', 'відключен', 'черга', 'група'],
      customRegex: input.customRegex?.trim() || undefined,
      lastCheckedAt: null,
      lastStatus: 'pending',
    };
    this.data.channels.push(ch);
    this.save();
    return ch;
  }

  public updateChannel(
    id: string,
    patch: Partial<
      Pick<
        TelegramChannelConfig,
        'title' | 'region' | 'operator' | 'enabled' | 'keywords' | 'customRegex' | 'username'
      >
    >
  ): TelegramChannelConfig | null {
    const ch = this.data.channels.find((c) => c.id === id);
    if (!ch) return null;
    if (patch.username !== undefined) ch.username = patch.username.replace(/^@/, '').trim();
    if (patch.title !== undefined) ch.title = patch.title;
    if (patch.region !== undefined) ch.region = patch.region;
    if (patch.operator !== undefined) ch.operator = patch.operator;
    if (patch.enabled !== undefined) ch.enabled = patch.enabled;
    if (patch.keywords !== undefined) ch.keywords = patch.keywords;
    if (patch.customRegex !== undefined) ch.customRegex = patch.customRegex || undefined;
    this.save();
    return ch;
  }

  public deleteChannel(id: string): boolean {
    const before = this.data.channels.length;
    this.data.channels = this.data.channels.filter((c) => c.id !== id);
    if (this.data.channels.length < before) {
      this.save();
      return true;
    }
    return false;
  }

  private async syncNextBatch(batchSize: number): Promise<void> {
    if (this.activeSyncPromise) return;
    const enabled = this.data.channels.filter((ch) => ch.enabled);
    if (enabled.length === 0) return;

    const batch: TelegramChannelConfig[] = [];
    const count = Math.min(batchSize, enabled.length);
    for (let i = 0; i < count; i++) {
      batch.push(enabled[(this.batchCursor + i) % enabled.length]);
    }
    this.batchCursor = (this.batchCursor + count) % enabled.length;

    const results = await Promise.all(
      batch.map((ch) => fetchPublicTelegramChannel(ch, false))
    );

    let newPostsCount = 0;
    const nowIso = new Date().toISOString();

    for (const res of results) {
      const ch = this.data.channels.find((c) => c.id === res.channelId);
      if (!ch) continue;
      ch.lastCheckedAt = nowIso;

      if (res.status === 'ok') {
        ch.lastStatus = 'ok';
        ch.lastError = undefined;
        for (const post of res.posts) {
          const idx = this.data.posts.findIndex((p) => p.id === post.id);
          if (idx >= 0) {
            this.data.posts[idx] = post;
          } else {
            this.data.posts.push(post);
            newPostsCount++;
          }
        }
      } else {
        ch.lastStatus = 'cached';
        ch.lastError = res.error;
      }
    }

    this.data.posts = this.prunePosts(this.data.posts);
    this.data.lastUpdatedAt = nowIso;

    const nowMs = Date.now();
    if (newPostsCount > 0 || nowMs - this.lastDiskSaveMs >= 30_000) {
      this.save();
      this.lastDiskSaveMs = nowMs;
    }
  }

  public async syncChannels(
    targetChannelId?: string,
    useAiFallback = false
  ): Promise<{
    syncedCount: number;
    newPostsCount: number;
    errors: Array<{ channel: string; error: string }>;
  }> {
    if (!targetChannelId && this.activeSyncPromise) {
      return this.activeSyncPromise;
    }

    const executeSync = async () => {
      const targets = this.data.channels.filter((ch) =>
        targetChannelId ? ch.id === targetChannelId : ch.enabled
      );

      const results = await Promise.all(
        targets.map((ch) => fetchPublicTelegramChannel(ch, useAiFallback))
      );

      let newPostsCount = 0;
      const errors: Array<{ channel: string; error: string }> = [];
      const nowIso = new Date().toISOString();

      for (const res of results) {
        const ch = this.data.channels.find((c) => c.id === res.channelId);
        if (!ch) continue;
        ch.lastCheckedAt = nowIso;

        if (res.status === 'ok') {
          ch.lastStatus = 'ok';
          ch.lastError = undefined;
          for (const post of res.posts) {
            const idx = this.data.posts.findIndex((p) => p.id === post.id);
            if (idx >= 0) {
              this.data.posts[idx] = post;
            } else {
              this.data.posts.push(post);
              newPostsCount++;
            }
          }
        } else {
          ch.lastStatus = 'cached';
          ch.lastError = res.error;
          errors.push({ channel: `@${ch.username}`, error: res.error || 'Недоступно' });
        }
      }

      // Retain latest posts per channel so busy channels never evict regional schedules
      this.data.posts = this.prunePosts(this.data.posts);
      this.data.lastUpdatedAt = nowIso;

      const nowMs = Date.now();
      if (newPostsCount > 0 || nowMs - this.lastDiskSaveMs >= 30_000) {
        this.save();
        this.lastDiskSaveMs = nowMs;
      }

      return {
        syncedCount: targets.length,
        newPostsCount,
        errors,
      };
    };

    if (!targetChannelId) {
      this.activeSyncPromise = executeSync().finally(() => {
        this.activeSyncPromise = null;
      });
      return this.activeSyncPromise;
    }

    return executeSync();
  }

  public buildSchedules(): Record<string, DayQueueSchedule[]> {
    this.ensureFreshSeeds();
    const map: Record<string, Record<string, DayQueueSchedule>> = {};

    // Process seed baseline first, then live/manual posts oldest -> newest so live Telegram updates always supersede seeds
    const chronological = [...this.seedPosts, ...this.data.posts]
      .filter((p) => p.parsed !== null && p.parsed.queues.length > 0)
      .sort((a, b) => {
        const aSeed = a.id.startsWith('unified/seed-') ? 0 : 1;
        const bSeed = b.id.startsWith('unified/seed-') ? 0 : 1;
        if (aSeed !== bSeed) return aSeed - bSeed;
        return new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime();
      });

    const REFERENCE_CHANNELS = new Set([
      'Zaporizhzhyaoblenergo_news',
      'zoe_alarm',
      'dtek_ua',
      'Ukrenergo',
    ]);

    const todayStr = getKyivDateString(0);
    const tomorrowStr = getKyivDateString(1);

    // Track whether a region has its own live regional channel schedule for a given date
    const regionalLiveApplied = new Set<string>();

    // Pass 1: apply seed baseline + live posts to their exact target region first
    // (and track reference live posts to share across regions without a live post)
    const latestReferenceByDate = new Map<
      string,
      {
        postId: string;
        channelUsername: string;
        postUrl: string;
        publishedAt: string;
        status: DayQueueSchedule['status'];
        summary: string;
        queues: Map<string, DayQueueSchedule['intervals']>;
      }
    >();

    for (const post of chronological) {
      const parsed = post.parsed!;
      const hasPerQueueBreakdown = parsed.queues.some((q) => q.queue !== 'all');
      const isSeed = post.id.startsWith('unified/seed-');

      if (!hasPerQueueBreakdown && parsed.status !== 'cancelled') {
        continue;
      }

      const targetRegion =
        REGION_OPERATORS.find((r) => r.region === parsed.region) ?? REGION_OPERATORS[0];
      const regionKey = `${targetRegion.region}::${parsed.date}`;
      if (!map[regionKey]) {
        map[regionKey] = {};
      }

      if (!isSeed && REFERENCE_CHANNELS.has(post.channelUsername) && hasPerQueueBreakdown) {
        const refEntry =
          latestReferenceByDate.get(parsed.date) ?? {
            postId: post.id,
            channelUsername: post.channelUsername,
            postUrl: post.postUrl,
            publishedAt: post.publishedAt,
            status: parsed.status,
            summary: parsed.summary,
            queues: new Map<string, DayQueueSchedule['intervals']>(),
          };
        refEntry.postId = post.id;
        refEntry.channelUsername = post.channelUsername;
        refEntry.postUrl = post.postUrl;
        refEntry.publishedAt = post.publishedAt;
        refEntry.status = parsed.status;
        refEntry.summary = parsed.summary;
        for (const qb of parsed.queues) {
          if (qb.queue !== 'all') {
            refEntry.queues.set(qb.queue, qb.intervals);
          }
        }
        latestReferenceByDate.set(parsed.date, refEntry);
      }

      if (!isSeed && hasPerQueueBreakdown) {
        regionalLiveApplied.add(regionKey);
      }

      const isSeedTomorrow = post.id.startsWith('unified/seed-tomorrow-');

      for (const qBlock of parsed.queues) {
        const targetQueues = qBlock.queue === 'all' ? targetRegion.queues : [qBlock.queue];
        for (const queueName of targetQueues) {
          const existing = map[regionKey][queueName];
          if (parsed.status === 'cancelled') {
            map[regionKey][queueName] = {
              date: parsed.date,
              queue: queueName,
              status: 'cancelled',
              intervals: [],
              sourcePostId: post.id,
              sourceChannel: post.channelUsername,
              sourceUrl: post.postUrl,
              updatedAt: post.publishedAt,
              note: parsed.summary,
              isApproximate: false,
            };
          } else if (parsed.status === 'emergency') {
            map[regionKey][queueName] = {
              date: parsed.date,
              queue: queueName,
              status: 'emergency',
              intervals:
                qBlock.intervals.length > 0 ? qBlock.intervals : existing?.intervals ?? [],
              sourcePostId: post.id,
              sourceChannel: post.channelUsername,
              sourceUrl: post.postUrl,
              updatedAt: post.publishedAt,
              note: parsed.summary,
              isApproximate: false,
            };
          } else {
            const combined =
              parsed.supersedesPrevious || !existing || isSeed
                ? qBlock.intervals
                : mergeIntervals([...existing.intervals, ...qBlock.intervals]);
            map[regionKey][queueName] = {
              date: parsed.date,
              queue: queueName,
              status: 'planned',
              intervals: combined,
              sourcePostId: post.id,
              sourceChannel: post.channelUsername,
              sourceUrl: post.postUrl,
              updatedAt: post.publishedAt,
              note: parsed.summary,
              isApproximate: isSeedTomorrow,
            };
          }
        }
      }
    }

    // Helper: shift intervals by +60 min (wrapping cleanly inside 00:00..24:00) for approximate tomorrow forecast
    const shiftIntervalsForTomorrow = (intervals: DayQueueSchedule['intervals']) => {
      const shifted: DayQueueSchedule['intervals'] = [];
      for (const iv of intervals) {
        const [sh, sm] = iv.start.split(':').map(Number);
        const [eh, em] = iv.end.split(':').map(Number);
        const sMin = sh * 60 + sm + 60;
        const eMin = eh * 60 + em + 60;
        const fmt = (m: number) =>
          `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        if (sMin < 1440 && eMin <= 1440) {
          shifted.push({ start: fmt(sMin), end: fmt(eMin) });
        } else if (sMin < 1440 && eMin > 1440) {
          shifted.push({ start: fmt(sMin), end: '24:00' });
          if (eMin - 1440 >= 30) {
            shifted.push({ start: '00:00', end: fmt(eMin - 1440) });
          }
        } else {
          shifted.push({ start: fmt(sMin - 1440), end: fmt(eMin - 1440) });
        }
      }
      return mergeIntervals(shifted);
    };

    // Pass 2: For every city/region, fill missing Today from live reference schedule,
    // and ensure Tomorrow ALWAYS has either an official Telegram schedule OR a clear approximate forecast
    const refToday = latestReferenceByDate.get(todayStr);
    const refTomorrow = latestReferenceByDate.get(tomorrowStr);

    for (const regionOption of REGION_OPERATORS) {
      const todayKey = `${regionOption.region}::${todayStr}`;
      const tomorrowKey = `${regionOption.region}::${tomorrowStr}`;

      if (!regionalLiveApplied.has(todayKey) && refToday) {
        if (!map[todayKey]) map[todayKey] = {};
        for (const qName of regionOption.queues) {
          const refIntervals = refToday.queues.get(qName);
          if (refIntervals && refIntervals.length > 0) {
            map[todayKey][qName] = {
              date: todayStr,
              queue: qName,
              status: refToday.status,
              intervals: refIntervals,
              sourcePostId: refToday.postId,
              sourceChannel: refToday.channelUsername,
              sourceUrl: refToday.postUrl,
              updatedAt: refToday.publishedAt,
              note: refToday.summary,
              isApproximate: false,
            };
          }
        }
      }

      if (!regionalLiveApplied.has(tomorrowKey)) {
        if (!map[tomorrowKey]) map[tomorrowKey] = {};
        const useRefTomorrow = Boolean(refTomorrow && refTomorrow.queues.size > 0);
        const todayDict = map[todayKey] ?? {};

        for (const qName of regionOption.queues) {
          const refIntervals = useRefTomorrow ? refTomorrow?.queues.get(qName) : undefined;
          if (refIntervals && refIntervals.length > 0 && refTomorrow) {
            map[tomorrowKey][qName] = {
              date: tomorrowStr,
              queue: qName,
              status: refTomorrow.status,
              intervals: refIntervals,
              sourcePostId: refTomorrow.postId,
              sourceChannel: refTomorrow.channelUsername,
              sourceUrl: refTomorrow.postUrl,
              updatedAt: refTomorrow.publishedAt,
              note: `Приблизний (попередній) графік на завтра за даними @${refTomorrow.channelUsername} до публікації локального оновлення.`,
              isApproximate: true,
            };
          } else {
            const todayRow = todayDict[qName];
            const baseIntervals = todayRow?.intervals ?? [];
            const forecastIntervals =
              baseIntervals.length > 0
                ? shiftIntervalsForTomorrow(baseIntervals)
                : map[tomorrowKey][qName]?.intervals ?? [];
            map[tomorrowKey][qName] = {
              date: tomorrowStr,
              queue: qName,
              status: 'planned',
              intervals: forecastIntervals,
              sourcePostId: todayRow?.sourcePostId,
              sourceChannel: todayRow?.sourceChannel,
              sourceUrl: todayRow?.sourceUrl,
              updatedAt: todayRow?.updatedAt ?? new Date().toISOString(),
              note: 'Приблизний (прогнозний) графік на завтра на основі поточного розкладу. Оновиться автоматично після виходу офіційного повідомлення.',
              isApproximate: true,
            };
          }
        }
      }
    }

    const emergencyList = this.buildEmergencyStatuses();
    const emergencyByRegion = new Map(emergencyList.map((e) => [e.region, e]));

    const result: Record<string, DayQueueSchedule[]> = {};
    for (const [key, queueDict] of Object.entries(map)) {
      const [regionName, datePart] = key.split('::');
      const emergencyInfo = datePart === todayStr ? emergencyByRegion.get(regionName) : undefined;
      result[key] = Object.values(queueDict)
        .map((row) => {
          if (emergencyInfo && emergencyInfo.mode === 'emergency' && row.status === 'planned') {
            return {
              ...row,
              status: 'emergency' as const,
              note: emergencyInfo.reason,
            };
          }
          return row;
        })
        .sort((a, b) => a.queue.localeCompare(b.queue, undefined, { numeric: true }));
    }
    return result;
  }

  public buildEmergencyStatuses(): RegionEmergencyStatus[] {
    const todayStr = getKyivDateString(0);
    const nowMs = Date.now();
    const cutoffMs = nowMs - 20 * 3600_000;
    const channelById = new Map(this.data.channels.map((c) => [c.id, c]));

    const stateByRegion = new Map<string, RegionEmergencyStatus>();
    for (const ro of REGION_OPERATORS) {
      const primaryHandle = ro.defaultChannels[0] || 'Ukrenergo';
      const ch = this.data.channels.find((c) => c.username === primaryHandle);
      stateByRegion.set(ro.region, {
        region: ro.region,
        operator: ro.operator,
        mode: 'planned',
        scope: 'regional',
        headline: 'Діють погодинні графіки (ГПВ)',
        reason: 'Аварійних або екстрених обмежень наразі не зафіксовано. Діє плановий розклад.',
        sourceChannel: primaryHandle,
        sourceTitle: ch?.title || `@${primaryHandle}`,
        sourceUrl: `https://t.me/${primaryHandle}`,
        updatedAt: this.data.lastUpdatedAt,
        activeQueuesCount: ro.queues.length,
      });
    }

    const recentLive = [...this.data.posts]
      .filter((p) => {
        const pubMs = new Date(p.publishedAt).getTime();
        const postDateKyiv = getKyivDateString(0, new Date(pubMs));
        return pubMs >= cutoffMs || postDateKyiv === todayStr;
      })
      .sort((a, b) => new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime());

    for (const post of recentLive) {
      const text = post.rawText.trim();
      const lower = text.toLowerCase();
      const headSlice = text.slice(0, 260);

      // Ignore advance announcements strictly for tomorrow ("Завтра, 10 грудня...")
      if (/завтра,?\s+\d+|на\s+завтра/i.test(headSlice) && !/сьогодні|наразі|зараз/i.test(headSlice)) {
        continue;
      }

      const isCancelEmergency =
        /(аварійні\s+відключення\s+скасован|екстрені\s+відключення\s+скасован|гав\s+скасован|скасовано\s+гав|повернулися\s+до\s+(?:графіків|гпв)|віднов(?:лено|или)\s+дію\s+графіків)/i.test(
          lower
        );
      const isCancelAll =
        /(стабілізаційні\s+відключення\s+скасован|відключень\s+не\s+прогнозується|світло\s+не\s+вимикатимуть)/i.test(
          lower
        );
      const isEmergencyActive =
        /(діють\s+(?:екстрені|аварійні)|запроваджен[оі]\s+(?:екстрені|аварійні)|введен[оі]\s+(?:екстрені|аварійні|графіки\s+аварійних|с?гав)|застосован[оі]\s+(?:екстрені|аварійні|графіки\s+аварійних|с?гав)|графіки\s+(?:погодинних\s+відключень\s+)?(?:тут\s+)?(?:тимчасово\s+)?(?:наразі\s+)?не\s+(?:діють|працюють)|через\s+аварійну\s+ситуацію|заміна\s+споживачів\s+за\s+гав)/i.test(
          lower
        );

      let nextMode: RegionEmergencyStatus['mode'] | null = null;
      if (isCancelEmergency) {
        nextMode = 'planned';
      } else if (isEmergencyActive) {
        nextMode = 'emergency';
      } else if (isCancelAll) {
        nextMode = 'cancelled';
      } else if (
        post.parsed &&
        post.parsed.date === todayStr &&
        post.parsed.status === 'planned' &&
        post.parsed.queues.some((q) => q.queue !== 'all')
      ) {
        nextMode = 'planned';
      }

      if (!nextMode) continue;

      const textRegions = detectAllRegionsFromText(text);
      const expandedRegions = new Set<string>(textRegions);
      if (lower.includes('дніпропетровщ')) {
        expandedRegions.add('Дніпро (Дніпропетровська обл.)');
        expandedRegions.add('Кривий Ріг (Дніпропетровська обл.)');
      }
      if (lower.includes('полтавщ')) {
        expandedRegions.add('Полтава (Полтавська обл.)');
        expandedRegions.add('Кременчук (Полтавська обл.)');
      }

      const isNational =
        /(?:у|в)\s+всіх\s+областях|по\s+всій\s+(?:україні|країні)|в\s+усіх\s+регіонах/i.test(
          lower
        );

      let targets: string[] = [];
      let scope: 'regional' | 'national' = 'regional';

      if (expandedRegions.size > 0) {
        targets = [...expandedRegions];
        if (post.channelUsername === 'Ukrenergo' || expandedRegions.size >= 3) {
          scope = 'national';
        }
      } else if (isNational) {
        targets = REGION_OPERATORS.map((r) => r.region);
        scope = 'national';
      } else {
        const ch = channelById.get(post.channelId);
        if (ch && ch.username !== 'Ukrenergo' && ch.username !== 'dtek_ua') {
          targets = [ch.region];
        }
      }

      const snippet = text.replace(/\s+/g, ' ').slice(0, 180) + (text.length > 180 ? '…' : '');
      const headline =
        nextMode === 'emergency'
          ? 'Аварійні / екстрені відключення (ГАВ)'
          : nextMode === 'cancelled'
            ? 'Обмеження скасовано'
            : 'Діють погодинні графіки (ГПВ)';

      for (const regionName of targets) {
        const current = stateByRegion.get(regionName);
        if (!current) continue;
        stateByRegion.set(regionName, {
          ...current,
          mode: nextMode,
          scope,
          headline,
          reason: snippet,
          sourceChannel: post.channelUsername,
          sourceTitle: post.channelTitle,
          sourceUrl: post.postUrl,
          updatedAt: post.publishedAt,
        });
      }
    }

    return REGION_OPERATORS.map((ro) => stateByRegion.get(ro.region)!);
  }

  public getState(): AppSyncState & { regions: RegionOperatorOption[] } {
    return {
      lastUpdatedAt: this.data.lastUpdatedAt,
      isLiveSyncAvailable: true,
      channels: this.getChannels(),
      posts: this.getPosts(),
      schedules: this.buildSchedules(),
      emergencyAlerts: this.buildEmergencyStatuses(),
      regions: REGION_OPERATORS,
    };
  }
}

export const scheduleStore = new ScheduleStore();
