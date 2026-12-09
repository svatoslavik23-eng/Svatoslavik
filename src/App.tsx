import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Sun,
} from 'lucide-react';
import type {
  AppSyncState,
  RegionOperatorOption,
  UserPreferences,
} from './types/outage';
import {
  evaluateLiveQueueStatus,
  getKyivNowParts,
  loadCachedState,
  loadPreferences,
  saveCachedState,
  savePreferences,
} from './utils/scheduleEngine';
import { ScheduleDashboard } from './components/ScheduleDashboard';
import { EmergencyAllRegions } from './components/EmergencyAllRegions';
import { SourceFeed } from './components/SourceFeed';
import { ParserSandbox } from './components/ParserSandbox';
import { ChannelAdmin } from './components/ChannelAdmin';

type ActiveTab = 'dashboard' | 'emergency' | 'feed' | 'parser' | 'channels';

export default function App() {
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [appState, setAppState] = useState<
    (AppSyncState & { regions: RegionOperatorOption[] }) | null
  >(() => loadCachedState());
  const [loading, setLoading] = useState<boolean>(!loadCachedState());
  const [syncing, setSyncing] = useState<boolean>(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState<boolean>(true);
  const [syncingChannelId, setSyncingChannelId] = useState<string | null>(null);
  const [isOfflineOrStale, setIsOfflineOrStale] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'denied'
  );

  const sentAlertsRef = useRef<Set<string>>(new Set());
  const lastPostIdRef = useRef<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (prefs.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    savePreferences(prefs);
  }, [prefs]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 5000);
  }, []);

  const dispatchBrowserNotification = useCallback(
    (title: string, body: string) => {
      showToast(`${title}: ${body}`);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(title, { body });
        } catch {
          // Fallback already shown via toast
        }
      }
    },
    [showToast]
  );

  const applyNewState = useCallback(
    (nextState: AppSyncState & { regions: RegionOperatorOption[] }, notifyIfNew = false) => {
      const newestPost = nextState.posts[0];
      if (
        notifyIfNew &&
        prefs.notifyOnNewSchedule &&
        newestPost &&
        lastPostIdRef.current &&
        newestPost.id !== lastPostIdRef.current &&
        newestPost.parsed?.region === prefs.region
      ) {
        dispatchBrowserNotification(
          `Оновлення графіка (${prefs.region})`,
          newestPost.parsed.summary
        );
      }
      if (newestPost) {
        lastPostIdRef.current = newestPost.id;
      }

      setAppState(nextState);
      saveCachedState(nextState);
      setIsOfflineOrStale(false);
    },
    [prefs.notifyOnNewSchedule, prefs.region, dispatchBrowserNotification]
  );

  const fetchInitialState = useCallback(async (notifyIfNew = false) => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error('Server error');
      const data = (await res.json()) as AppSyncState & {
        regions: RegionOperatorOption[];
      };
      applyNewState(data, notifyIfNew);
    } catch {
      setIsOfflineOrStale(true);
    } finally {
      setLoading(false);
    }
  }, [applyNewState]);

  useEffect(() => {
    void fetchInitialState(false);
    if (!autoRefreshEnabled) return;
    const pollId = window.setInterval(() => {
      void fetchInitialState(true);
    }, 3_000);
    return () => window.clearInterval(pollId);
  }, [fetchInitialState, autoRefreshEnabled]);

  useEffect(() => {
    if (!appState || prefs.notifyBeforeMinutes === 0) return;
    const { dateStr: todayStr, tomorrowStr } = getKyivNowParts(now);
    const todayAll = appState.schedules[`${prefs.region}::${todayStr}`] ?? [];
    const tomorrowAll = appState.schedules[`${prefs.region}::${tomorrowStr}`] ?? [];
    const todayQ = todayAll.find((q) => q.queue === prefs.queue);
    const tomorrowQ = tomorrowAll.find((q) => q.queue === prefs.queue);

    const live = evaluateLiveQueueStatus(todayQ, tomorrowQ, now);
    if (
      live.minutesUntilOutage !== null &&
      live.minutesUntilOutage <= prefs.notifyBeforeMinutes &&
      live.minutesUntilOutage > 0 &&
      live.nextEventTime
    ) {
      const alertKey = `${todayStr}-${prefs.region}-${prefs.queue}-${live.nextEventTime}-${prefs.notifyBeforeMinutes}`;
      if (!sentAlertsRef.current.has(alertKey)) {
        sentAlertsRef.current.add(alertKey);
        dispatchBrowserNotification(
          `Черга ${prefs.queue}: незабаром відключення`,
          `Орієнтовно через ${live.minutesUntilOutage} хв (о ${live.nextEventTime}).`
        );
      }
    }
  }, [appState, now, prefs.notifyBeforeMinutes, prefs.queue, prefs.region, dispatchBrowserNotification]);

  const handleManualSync = async (channelId?: string) => {
    if (channelId) {
      setSyncingChannelId(channelId);
    } else {
      setSyncing(true);
    }
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelId, useAiFallback: true }),
      });
      if (!res.ok) throw new Error('Не вдалося синхронізувати');
      const data = (await res.json()) as {
        report: { syncedCount: number; newPostsCount: number; errors: Array<{ channel: string; error: string }> };
        state: AppSyncState & { regions: RegionOperatorOption[] };
      };
      applyNewState(data.state, true);
      if (data.report.errors.length > 0 && data.report.newPostsCount === 0) {
        showToast(
          `Перевірено ${data.report.syncedCount} джерел(а). Частина каналів використовує кеш.`
        );
      } else {
        showToast(
          `Оновлено ${data.report.syncedCount} джерел(а) · нових постів: ${data.report.newPostsCount}`
        );
      }
    } catch {
      setIsOfflineOrStale(true);
      showToast('Мережа або джерело недоступні — відображається збережений кеш.');
    } finally {
      setSyncing(false);
      setSyncingChannelId(null);
    }
  };

  const requestNotificationAccess = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Браузерні сповіщення не підтримуються у цьому середовищі.');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      dispatchBrowserNotification(
        'Сповіщення СвітлоМонітор увімкнено',
        `Попереджатимемо за ${prefs.notifyBeforeMinutes || 15} хв для черги ${prefs.queue}.`
      );
    } else {
      showToast('Доступ до сповіщень заблоковано. Використовуватимуться сповіщення на екрані.');
    }
  };

  const regions = useMemo(() => appState?.regions ?? [], [appState]);
  const currentRegionOption = useMemo(
    () =>
      regions.find((r) => r.region === prefs.region) ??
      regions.find((r) => r.region.includes(prefs.region)) ??
      regions[0],
    [regions, prefs.region]
  );

  useEffect(() => {
    if (currentRegionOption && currentRegionOption.region !== prefs.region) {
      setPrefs((prev) => ({
        ...prev,
        region: currentRegionOption.region,
        operator: currentRegionOption.operator,
      }));
    }
  }, [currentRegionOption, prefs.region]);

  const availableQueues = currentRegionOption?.queues ?? [
    '1.1',
    '1.2',
    '2.1',
    '2.2',
    '3.1',
    '3.2',
    '4.1',
    '4.2',
    '5.1',
    '5.2',
    '6.1',
    '6.2',
  ];

  const handleRegionChange = (regionName: string) => {
    const matched = regions.find((r) => r.region === regionName);
    setPrefs((prev) => ({
      ...prev,
      region: regionName,
      operator: matched?.operator || prev.operator,
      queue: matched?.queues.includes(prev.queue)
        ? prev.queue
        : matched?.queues[0] || '1.1',
    }));
  };

  const emergencyCount = useMemo(
    () => (appState?.emergencyAlerts ?? []).filter((e) => e.mode === 'emergency').length,
    [appState]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] dark:bg-[#0C0E11] text-[#141619] dark:text-[#F1F3F5]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#13161B]/95 backdrop-blur-sm border-b border-[#E4E2DC] dark:border-[#232830]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="text-lg font-extrabold tracking-tight text-[#141619] dark:text-[#F1F3F5] font-display whitespace-nowrap shrink-0 cursor-pointer"
          >
            СвітлоМонітор
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Основна навігація"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {(
              [
                { id: 'dashboard', label: 'Головна' },
                {
                  id: 'emergency',
                  label: emergencyCount > 0 ? `Аварійні (${emergencyCount})` : 'Аварійні (27)',
                },
                { id: 'feed', label: 'Джерела' },
                { id: 'parser', label: 'Парсер' },
                { id: 'channels', label: 'Канали' },
              ] as const
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-[#D97706] dark:border-[#F59E0B] text-[#141619] dark:text-[#F1F3F5] font-semibold'
                      : 'border-transparent text-[#5C6168] dark:text-[#8B929E] hover:text-[#141619] dark:hover:text-[#F1F3F5]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={syncing}
              onClick={() => handleManualSync()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#D97706] hover:bg-[#B45309] disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Синхронізація...' : 'Оновити зараз'}
            </button>
          </div>
        </div>

        {/* Mobile Secondary Nav */}
        <nav
          aria-label="Мобільна навігація"
          className="md:hidden border-t border-[#E4E2DC] dark:border-[#232830] px-4 py-1.5 flex items-center gap-4 overflow-x-auto text-xs font-medium"
        >
          {(
            [
              { id: 'dashboard', label: 'Головна' },
              {
                id: 'emergency',
                label: emergencyCount > 0 ? `Аварійні (${emergencyCount})` : 'Аварійні',
              },
              { id: 'feed', label: 'Джерела' },
              { id: 'parser', label: 'Парсер' },
              { id: 'channels', label: 'Канали' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`py-1 whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === item.id
                  ? 'border-[#D97706] dark:border-[#F59E0B] text-[#141619] dark:text-[#F1F3F5] font-semibold'
                  : 'border-transparent text-[#5C6168] dark:text-[#8B929E]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Workspace Control Strip */}
      <div className="border-b border-[#E4E2DC] dark:border-[#232830] bg-white/75 dark:bg-[#13161B]/75">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="region-select"
                className="text-xs font-medium text-[#5C6168] dark:text-[#8B929E] whitespace-nowrap"
              >
                Регіон:
              </label>
              <select
                id="region-select"
                value={currentRegionOption?.region ?? prefs.region}
                onChange={(e) => handleRegionChange(e.target.value)}
                className="h-9 max-w-[260px] px-3 text-xs font-medium rounded-md bg-white dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] focus:outline-none focus:ring-2 focus:ring-[#D97706] truncate"
              >
                {regions.map((r) => (
                  <option key={r.region} value={r.region}>
                    {r.region}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="queue-select"
                className="text-xs font-medium text-[#5C6168] dark:text-[#8B929E] whitespace-nowrap"
              >
                Черга:
              </label>
              <select
                id="queue-select"
                value={prefs.queue}
                onChange={(e) => setPrefs((p) => ({ ...p, queue: e.target.value }))}
                className="h-9 px-3 text-xs font-mono font-semibold rounded-md bg-white dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
              >
                {availableQueues.map((q) => (
                  <option key={q} value={q}>
                    Черга {q}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoRefreshEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                autoRefreshEnabled
                  ? 'border-[#D97706]/45 bg-[#D97706]/10 text-[#B45309] dark:text-[#F59E0B]'
                  : 'border-[#E4E2DC] dark:border-[#232830] bg-white dark:bg-[#0C0E11] text-[#5C6168] dark:text-[#8B929E]'
              }`}
              title="Автоматичне оновлення кожні 3 секунди"
            >
              {autoRefreshEnabled ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Авто 3с</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Пауза</span>
                </>
              )}
            </button>

            <select
              id="notify-select"
              aria-label="Час нагадування"
              value={prefs.notifyBeforeMinutes}
              onChange={(e) =>
                setPrefs((p) => ({
                  ...p,
                  notifyBeforeMinutes: Number(e.target.value) as 0 | 15 | 30,
                }))
              }
              className="h-9 px-2.5 text-xs rounded-md bg-white dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            >
              <option value={15}>Нагадати за 15 хв</option>
              <option value={30}>Нагадати за 30 хв</option>
              <option value={0}>Без нагадувань</option>
            </select>

            <button
              type="button"
              onClick={requestNotificationAccess}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-md border border-[#E4E2DC] dark:border-[#232830] bg-white dark:bg-[#0C0E11] hover:border-[#D97706] text-[#141619] dark:text-[#F1F3F5] transition-colors whitespace-nowrap"
            >
              {notifPermission === 'granted' ? (
                <Bell className="w-3.5 h-3.5 text-[#D97706] dark:text-[#F59E0B]" />
              ) : (
                <BellOff className="w-3.5 h-3.5 text-[#5C6168] dark:text-[#8B929E]" />
              )}
              <span className="hidden sm:inline">
                {notifPermission === 'granted' ? 'Сповіщення увімк.' : 'Сповіщення'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setPrefs((p) => ({
                  ...p,
                  theme: p.theme === 'dark' ? 'light' : 'dark',
                }))
              }
              aria-label="Перемкнути тему"
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-md border border-[#E4E2DC] dark:border-[#232830] bg-white dark:bg-[#0C0E11] hover:border-[#D97706] text-[#141619] dark:text-[#F1F3F5] transition-colors whitespace-nowrap"
            >
              {prefs.theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span className="hidden sm:inline">Світла</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#5C6168]" />
                  <span className="hidden sm:inline">Темна</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {toastMessage && (
          <div
            role="status"
            className="mb-5 px-4 py-3 rounded-md bg-[#141619] dark:bg-[#F1F3F5] text-white dark:text-[#0C0E11] text-xs sm:text-sm flex items-center justify-between gap-4 border border-[#232830]"
          >
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-xs underline shrink-0"
            >
              Закрити
            </button>
          </div>
        )}

        {loading || !appState ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-56 rounded-lg bg-[#E4E2DC] dark:bg-[#13161B]" />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="h-72 rounded-lg bg-[#E4E2DC] dark:bg-[#13161B]" />
              <div className="h-72 rounded-lg bg-[#E4E2DC] dark:bg-[#13161B]" />
            </div>
          </div>
        ) : activeTab === 'dashboard' ? (
          <ScheduleDashboard
            prefs={prefs}
            availableQueues={availableQueues}
            schedules={appState.schedules}
            emergencyAlerts={appState.emergencyAlerts ?? []}
            lastUpdatedAt={appState.lastUpdatedAt}
            isOfflineOrStale={isOfflineOrStale}
            now={now}
            onSelectQueue={(q) => setPrefs((p) => ({ ...p, queue: q }))}
            onSelectRegion={(r) => handleRegionChange(r)}
            onOpenEmergencyMonitor={() => setActiveTab('emergency')}
          />
        ) : activeTab === 'emergency' ? (
          <EmergencyAllRegions
            alerts={appState.emergencyAlerts ?? []}
            posts={appState.posts}
            selectedRegion={prefs.region}
            lastUpdatedAt={appState.lastUpdatedAt}
            autoRefreshEnabled={autoRefreshEnabled}
            syncing={syncing}
            onToggleAutoRefresh={() => setAutoRefreshEnabled((v) => !v)}
            onManualSync={() => handleManualSync()}
            onSelectRegion={(r) => {
              handleRegionChange(r);
              setActiveTab('dashboard');
            }}
          />
        ) : activeTab === 'feed' ? (
          <SourceFeed posts={appState.posts} selectedQueue={prefs.queue} />
        ) : activeTab === 'parser' ? (
          <ParserSandbox
            region={prefs.region}
            operator={prefs.operator}
            regions={regions}
            onAppliedState={(next) => {
              applyNewState(next, false);
              showToast('Розклад оновлено на основі розпарсеного повідомлення.');
            }}
          />
        ) : (
          <ChannelAdmin
            channels={appState.channels}
            regions={regions}
            onStateChange={(next) => applyNewState(next, false)}
            onSyncChannel={(channelId) => handleManualSync(channelId)}
            syncingChannelId={syncingChannelId}
          />
        )}
      </main>

      {/* Clean Quiet Footer */}
      <footer className="border-t border-[#E4E2DC] dark:border-[#232830] py-4 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5C6168] dark:text-[#8B929E]">
          <span>СвітлоМонітор · Моніторинг графіків та аварійних відключень по Україні</span>
          <span>Локальне кешування активне · Автооновлення кожні 3 секунди</span>
        </div>
      </footer>
    </div>
  );
}
