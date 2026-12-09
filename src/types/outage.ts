export type OutageStatusType = 'planned' | 'emergency' | 'cancelled';

export interface TimeInterval {
  start: string; // HH:MM (00:00 - 23:59)
  end: string;   // HH:MM (00:01 - 24:00)
}

export interface QueueScheduleBlock {
  queue: string; // e.g., "1.1", "1.2", "2.1", ... "6.2" or "all"
  intervals: TimeInterval[];
}

export interface NormalizedScheduleUpdate {
  date: string; // YYYY-MM-DD
  region: string;
  operator: string;
  status: OutageStatusType;
  queues: QueueScheduleBlock[];
  summary: string;
  parserMethod: 'regex' | 'gemini' | 'hybrid';
  confidence: number;
  supersedesPrevious: boolean;
}

export interface TelegramPost {
  id: string;
  channelId: string;
  channelUsername: string;
  channelTitle: string;
  postUrl: string;
  publishedAt: string; // ISO string
  rawText: string;
  parsed: NormalizedScheduleUpdate | null;
  isRelevant: boolean;
}

export interface TelegramChannelConfig {
  id: string;
  username: string; // without @, e.g. "Ukrenergo", "dtek_ua"
  title: string;
  region: string;
  operator: string;
  enabled: boolean;
  keywords: string[];
  customRegex?: string;
  lastCheckedAt: string | null;
  lastStatus: 'ok' | 'error' | 'cached' | 'pending';
  lastError?: string;
  postsCount?: number;
}

export interface RegionOperatorOption {
  region: string;
  operator: string;
  queues: string[];
  defaultChannels: string[];
}

export interface DayQueueSchedule {
  date: string;
  queue: string;
  status: OutageStatusType;
  intervals: TimeInterval[];
  sourcePostId?: string;
  sourceChannel?: string;
  sourceUrl?: string;
  updatedAt: string;
  note?: string;
  isApproximate?: boolean;
}

export interface RegionEmergencyStatus {
  region: string;
  operator: string;
  mode: OutageStatusType; // 'emergency' = ГАВ/Екстрені, 'planned' = ГПВ, 'cancelled' = Скасовано
  scope: 'regional' | 'national';
  headline: string;
  reason: string;
  sourceChannel: string;
  sourceTitle: string;
  sourceUrl: string;
  updatedAt: string;
  activeQueuesCount: number;
}

export interface AppSyncState {
  lastUpdatedAt: string;
  isLiveSyncAvailable: boolean;
  channels: TelegramChannelConfig[];
  posts: TelegramPost[];
  schedules: Record<string, DayQueueSchedule[]>; // key: `${region}::${date}`
  emergencyAlerts: RegionEmergencyStatus[];
}

export interface UserPreferences {
  region: string;
  operator: string;
  queue: string;
  notifyBeforeMinutes: 15 | 30 | 0; // 0 = disabled
  notifyOnNewSchedule: boolean;
  theme: 'dark' | 'light';
}
