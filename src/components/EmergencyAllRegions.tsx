import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type {
  OutageStatusType,
  RegionEmergencyStatus,
  TelegramPost,
} from '../types/outage';
import { formatDateTimeUk } from '../utils/scheduleEngine';

interface EmergencyAllRegionsProps {
  alerts: RegionEmergencyStatus[];
  posts: TelegramPost[];
  selectedRegion: string;
  lastUpdatedAt: string;
  autoRefreshEnabled: boolean;
  syncing: boolean;
  onToggleAutoRefresh: () => void;
  onManualSync: () => void;
  onSelectRegion: (region: string) => void;
}

type ModeFilter = 'all' | OutageStatusType;

export const EmergencyAllRegions: React.FC<EmergencyAllRegionsProps> = ({
  alerts,
  posts,
  selectedRegion,
  lastUpdatedAt,
  autoRefreshEnabled,
  syncing,
  onToggleAutoRefresh,
  onManualSync,
  onSelectRegion,
}) => {
  const [filter, setFilter] = useState<ModeFilter>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    let emergency = 0;
    let planned = 0;
    let cancelled = 0;
    for (const a of alerts) {
      if (a.mode === 'emergency') emergency++;
      else if (a.mode === 'cancelled') cancelled++;
      else planned++;
    }
    return { total: alerts.length, emergency, planned, cancelled };
  }, [alerts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return alerts
      .filter((item) => {
        if (filter !== 'all' && item.mode !== filter) return false;
        if (
          q &&
          !item.region.toLowerCase().includes(q) &&
          !item.operator.toLowerCase().includes(q) &&
          !item.reason.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Emergency regions first, then selected region, then alphabetical
        const rank = (m: OutageStatusType) => (m === 'emergency' ? 0 : m === 'cancelled' ? 2 : 1);
        const rDiff = rank(a.mode) - rank(b.mode);
        if (rDiff !== 0) return rDiff;
        if (a.region === selectedRegion) return -1;
        if (b.region === selectedRegion) return 1;
        return a.region.localeCompare(b.region, 'uk');
      });
  }, [alerts, filter, query, selectedRegion]);

  const recentEmergencyPosts = useMemo(() => {
    return posts
      .filter((p) => {
        const text = p.rawText.toLowerCase();
        return (
          p.parsed?.status === 'emergency' ||
          /екстрені|аварійні|\bгав\b|графіки\s+не\s+діють/i.test(text)
        );
      })
      .slice(0, 8);
  }, [posts]);

  return (
    <div className="space-y-6">
      {/* Header & Summary Telemetry Strip */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#E4E2DC] dark:border-[#232830]">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-[#5C6168] dark:text-[#8B929E]">
              <span>Загальнонаціональний моніторинг</span>
              <span aria-hidden="true">/</span>
              <span className="font-mono">Оновлено {formatDateTimeUk(lastUpdatedAt)}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#141619] dark:text-[#F1F3F5] font-display text-balance mt-1">
              Аварійні відключення по всіх областях України
            </h1>
            <p className="text-sm text-[#5C6168] dark:text-[#8B929E] mt-1">
              Автоматичне відстеження запровадження ГАВ, СГАВ та екстрених знеструмлень у реальному часі за даними обленерго та Укренерго.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleAutoRefresh}
              className={`inline-flex items-center gap-2 h-9 px-3.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                autoRefreshEnabled
                  ? 'border-[#D97706]/40 bg-[#D97706]/10 text-[#B45309] dark:text-[#F59E0B]'
                  : 'border-[#E4E2DC] dark:border-[#232830] bg-[#F7F6F2] dark:bg-[#1B1F26] text-[#5C6168] dark:text-[#8B929E]'
              }`}
            >
              {autoRefreshEnabled ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Автооновлення 3с: увімкн.</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Автооновлення: пауза</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={syncing}
              onClick={onManualSync}
              className="inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold rounded-md bg-[#141619] dark:bg-[#F1F3F5] text-white dark:text-[#0C0E11] hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Перевірка...' : 'Перевірити всі'}</span>
            </button>
          </div>
        </div>

        {/* Clean 4-column typographic summary strip with hairline dividers */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-5">
          <div>
            <p className="text-xs text-[#5C6168] dark:text-[#8B929E]">Усього міст та областей</p>
            <p className="text-2xl sm:text-3xl font-bold font-mono text-[#141619] dark:text-[#F1F3F5] mt-1">
              {counts.total}
            </p>
          </div>

          <div className="lg:border-l lg:border-[#E4E2DC] lg:dark:border-[#232830] lg:pl-6">
            <p className="text-xs text-[#DC2626] dark:text-[#EF4444] font-medium">
              Аварійні / екстрені (ГАВ)
            </p>
            <p className="text-2xl sm:text-3xl font-bold font-mono text-[#DC2626] dark:text-[#EF4444] mt-1">
              {counts.emergency}
            </p>
          </div>

          <div className="lg:border-l lg:border-[#E4E2DC] lg:dark:border-[#232830] lg:pl-6">
            <p className="text-xs text-[#D97706] dark:text-[#F59E0B] font-medium">
              Погодинні графіки (ГПВ)
            </p>
            <p className="text-2xl sm:text-3xl font-bold font-mono text-[#141619] dark:text-[#F1F3F5] mt-1">
              {counts.planned}
            </p>
          </div>

          <div className="lg:border-l lg:border-[#E4E2DC] lg:dark:border-[#232830] lg:pl-6">
            <p className="text-xs text-[#15803D] dark:text-[#22C55E] font-medium">
              Без обмежень / скасовано
            </p>
            <p className="text-2xl sm:text-3xl font-bold font-mono text-[#15803D] dark:text-[#22C55E] mt-1">
              {counts.cancelled}
            </p>
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#13161B] rounded-lg border border-[#E4E2DC] dark:border-[#232830] overflow-x-auto">
          {(
            [
              { id: 'all', label: `Усі (${counts.total})` },
              { id: 'emergency', label: `Аварійні (${counts.emergency})` },
              { id: 'planned', label: `Планові (${counts.planned})` },
              { id: 'cancelled', label: `Скасовано (${counts.cancelled})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-[#141619] dark:bg-[#F1F3F5] text-white dark:text-[#0C0E11]'
                  : 'text-[#5C6168] dark:text-[#8B929E] hover:text-[#141619] dark:hover:text-[#F1F3F5]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-[#5C6168] dark:text-[#8B929E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Пошук області, міста чи обленерго..."
            className="w-full h-9 pl-8 pr-3 text-xs rounded-lg bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] placeholder:text-[#5C6168] dark:placeholder:text-[#8B929E] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
          />
        </div>
      </div>

      {/* All Oblasts Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-10 text-center">
          <ShieldAlert className="w-8 h-8 text-[#5C6168] dark:text-[#8B929E] mx-auto mb-2" />
          <p className="text-sm font-medium text-[#141619] dark:text-[#F1F3F5]">
            За вашим фільтром регіонів не знайдено
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
            className="mt-3 px-4 py-2 text-xs font-semibold rounded-md bg-[#D97706] text-white hover:bg-[#B45309] transition-colors"
          >
            Скинути фільтри
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const isSelected = item.region === selectedRegion;
            const isEmergency = item.mode === 'emergency';
            const isCancelled = item.mode === 'cancelled';

            return (
              <article
                key={item.region}
                className={`flex flex-col justify-between bg-white dark:bg-[#13161B] rounded-lg p-5 border transition-colors ${
                  isEmergency
                    ? 'border-[#DC2626]/50 dark:border-[#EF4444]/40'
                    : isSelected
                      ? 'border-[#D97706] dark:border-[#F59E0B]'
                      : 'border-[#E4E2DC] dark:border-[#232830]'
                }`}
              >
                <div>
                  {/* Quiet metadata line */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        isEmergency
                          ? 'text-[#DC2626] dark:text-[#EF4444]'
                          : isCancelled
                            ? 'text-[#15803D] dark:text-[#22C55E]'
                            : 'text-[#D97706] dark:text-[#F59E0B]'
                      }`}
                    >
                      {isEmergency ? (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      ) : isCancelled ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {isEmergency
                        ? 'Аварійні (ГАВ)'
                        : isCancelled
                          ? 'Без обмежень'
                          : 'Планові (ГПВ)'}
                    </span>

                    <span className="text-[#5C6168] dark:text-[#8B929E] font-mono">
                      {isSelected ? 'Обраний регіон' : `${item.activeQueuesCount} черг`}
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-[#141619] dark:text-[#F1F3F5] font-display mt-2">
                    {item.region}
                  </h2>
                  <p className="text-xs text-[#5C6168] dark:text-[#8B929E] mt-0.5">
                    {item.operator}
                  </p>

                  <p className="text-xs text-[#141619]/85 dark:text-[#F1F3F5]/85 mt-3 leading-relaxed line-clamp-3">
                    {item.reason}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-[#E4E2DC] dark:border-[#232830] flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 truncate text-[#5C6168] dark:text-[#8B929E]">
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono hover:text-[#D97706] dark:hover:text-[#F59E0B] underline underline-offset-2"
                    >
                      @{item.sourceChannel}
                    </a>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono">{formatDateTimeUk(item.updatedAt)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectRegion(item.region)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-[#F7F6F2] dark:bg-[#1B1F26] hover:bg-[#D97706] hover:text-white dark:hover:bg-[#D97706] text-[#141619] dark:text-[#F1F3F5] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Черги</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Live Emergency Dispatch Log */}
      {recentEmergencyPosts.length > 0 && (
        <section className="bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6">
          <h2 className="text-lg font-bold text-[#141619] dark:text-[#F1F3F5] font-display pb-3 border-b border-[#E4E2DC] dark:border-[#232830]">
            Останні оперативні повідомлення про аварійні ситуації
          </h2>
          <div className="divide-y divide-[#E4E2DC] dark:divide-[#232830]">
            {recentEmergencyPosts.map((post) => (
              <div key={post.id} className="py-3.5 flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6168] dark:text-[#8B929E]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#141619] dark:text-[#F1F3F5]">
                      {post.channelTitle}
                    </span>
                    <span className="font-mono">@{post.channelUsername}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatDateTimeUk(post.publishedAt)}</span>
                    {post.parsed?.region && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#DC2626] dark:text-[#EF4444] font-medium">
                          {post.parsed.region}
                        </span>
                      </>
                    )}
                  </div>
                  <a
                    href={post.postUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#D97706] dark:text-[#F59E0B] hover:underline whitespace-nowrap shrink-0"
                  >
                    Оригінал
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
                <p className="text-xs sm:text-sm text-[#141619]/90 dark:text-[#F1F3F5]/90 leading-relaxed line-clamp-3">
                  {post.rawText}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
