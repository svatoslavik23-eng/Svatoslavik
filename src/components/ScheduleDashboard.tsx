import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  WifiOff,
  Zap,
  ZapOff,
} from 'lucide-react';
import type {
  DayQueueSchedule,
  RegionEmergencyStatus,
  UserPreferences,
} from '../types/outage';
import {
  evaluateLiveQueueStatus,
  formatCountdown,
  formatDateTimeUk,
  formatDurationHuman,
  getKyivNowParts,
  timeToMinutes,
} from '../utils/scheduleEngine';
import { TimelineBar } from './TimelineBar';

interface ScheduleDashboardProps {
  prefs: UserPreferences;
  availableQueues: string[];
  schedules: Record<string, DayQueueSchedule[]>;
  emergencyAlerts: RegionEmergencyStatus[];
  lastUpdatedAt: string;
  isOfflineOrStale: boolean;
  now: Date;
  onSelectQueue: (queue: string) => void;
  onSelectRegion: (region: string) => void;
  onOpenEmergencyMonitor: () => void;
}

export const ScheduleDashboard: React.FC<ScheduleDashboardProps> = ({
  prefs,
  availableQueues,
  schedules,
  emergencyAlerts,
  lastUpdatedAt,
  isOfflineOrStale,
  now,
  onSelectQueue,
  onSelectRegion,
  onOpenEmergencyMonitor,
}) => {
  const { dateStr: todayStr, tomorrowStr, clockText } = getKyivNowParts(now);

  const todayAll = schedules[`${prefs.region}::${todayStr}`] ?? [];
  const tomorrowAll = schedules[`${prefs.region}::${tomorrowStr}`] ?? [];

  const todayQueue = todayAll.find((q) => q.queue === prefs.queue);
  const tomorrowQueue = tomorrowAll.find((q) => q.queue === prefs.queue);

  const live = evaluateLiveQueueStatus(todayQueue, tomorrowQueue, now);
  const powerTodayMinutes = 1440 - live.totalOutageMinutesToday;

  const currentRegionEmergency = emergencyAlerts.find((e) => e.region === prefs.region);
  const activeEmergencyRegions = emergencyAlerts.filter((e) => e.mode === 'emergency');

  const phaseStyle = {
    power_on: {
      icon: Zap,
      accentText: 'text-[#15803D] dark:text-[#22C55E]',
      surfaceTint: 'bg-[#15803D]/10 dark:bg-[#22C55E]/15',
      label: 'Електропостачання активне',
    },
    cancelled: {
      icon: CheckCircle2,
      accentText: 'text-[#15803D] dark:text-[#22C55E]',
      surfaceTint: 'bg-[#15803D]/10 dark:bg-[#22C55E]/15',
      label: 'Обмеження скасовано',
    },
    outage_soon: {
      icon: Clock,
      accentText: 'text-[#D97706] dark:text-[#F59E0B]',
      surfaceTint: 'bg-[#D97706]/12 dark:bg-[#F59E0B]/15',
      label: 'Попередження про зміну',
    },
    outage_planned: {
      icon: ZapOff,
      accentText: 'text-[#DC2626] dark:text-[#EF4444]',
      surfaceTint: 'bg-[#DC2626]/10 dark:bg-[#EF4444]/15',
      label: 'Планове знеструмлення',
    },
    outage_emergency: {
      icon: AlertTriangle,
      accentText: 'text-[#DC2626] dark:text-[#EF4444]',
      surfaceTint: 'bg-[#DC2626]/12 dark:bg-[#EF4444]/15',
      label: 'Аварійний режим (ГАВ)',
    },
  }[live.phase];

  const StatusIcon = phaseStyle.icon;

  return (
    <div className="space-y-6">
      {/* Asymmetric 12-Column Control Deck: Live Status Left (7) + Instant Queue Grid Right (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Hero Status Panel */}
        <section className="lg:col-span-7 flex flex-col justify-between bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6 sm:p-7">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6168] dark:text-[#8B929E]">
              <span>{prefs.region}</span>
              <span aria-hidden="true">·</span>
              <span>{prefs.operator}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-[#141619] dark:text-[#F1F3F5]">
                Київ {clockText}
              </span>
            </div>

            <div className="mt-5 flex items-start gap-4">
              <div
                className={`w-12 h-12 rounded-lg flex items-center justify-center shrink-0 ${phaseStyle.surfaceTint} ${phaseStyle.accentText}`}
              >
                <StatusIcon className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className={`text-xs font-semibold ${phaseStyle.accentText}`}>
                  Черга {prefs.queue} · {phaseStyle.label}
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#141619] dark:text-[#F1F3F5] font-display text-balance mt-1">
                  {live.headline}
                </h1>
                <p className="text-sm text-[#5C6168] dark:text-[#8B929E] mt-1.5 leading-relaxed">
                  {live.sublabel}
                </p>
              </div>
            </div>

            {currentRegionEmergency?.mode === 'emergency' && (
              <div className="mt-5 p-3.5 rounded-md bg-[#DC2626]/8 dark:bg-[#EF4444]/10 border border-[#DC2626]/30 dark:border-[#EF4444]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-start gap-2 text-[#DC2626] dark:text-[#EF4444]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    У цьому регіоні зафіксовано аварійні відключення (ГАВ): {currentRegionEmergency.reason}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenEmergencyMonitor}
                  className="font-semibold text-[#DC2626] dark:text-[#EF4444] underline underline-offset-2 whitespace-nowrap shrink-0 self-end sm:self-center"
                >
                  Стан по областях
                </button>
              </div>
            )}
          </div>

          <div className="mt-6 pt-5 border-t border-[#E4E2DC] dark:border-[#232830]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 items-end">
              <div>
                <p className="text-xs text-[#5C6168] dark:text-[#8B929E]">
                  {live.nextEventLabel
                    ? `${live.nextEventLabel} (${live.nextEventTime})`
                    : 'Найближча подія'}
                </p>
                <p className="text-3xl sm:text-4xl font-bold font-mono tracking-tight text-[#141619] dark:text-[#F1F3F5] mt-1 tabular-nums">
                  {live.secondsUntilNextEvent !== null
                    ? formatCountdown(live.secondsUntilNextEvent)
                    : '—:—:—'}
                </p>
              </div>

              <div className="sm:border-l sm:border-[#E4E2DC] dark:sm:border-[#232830] sm:pl-5">
                <p className="text-xs text-[#5C6168] dark:text-[#8B929E]">Зі світлом сьогодні</p>
                <p className="text-xl font-bold font-mono text-[#15803D] dark:text-[#22C55E] mt-1">
                  {formatDurationHuman(powerTodayMinutes)}
                </p>
              </div>

              <div className="sm:border-l sm:border-[#E4E2DC] dark:sm:border-[#232830] sm:pl-5">
                <p className="text-xs text-[#5C6168] dark:text-[#8B929E]">Відключень сьогодні</p>
                <p className="text-xl font-bold font-mono text-[#141619] dark:text-[#F1F3F5] mt-1">
                  {formatDurationHuman(live.totalOutageMinutesToday)}
                </p>
              </div>
            </div>

            <div className="mt-5 pt-3.5 border-t border-[#E4E2DC] dark:border-[#232830] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5C6168] dark:text-[#8B929E]">
              <div className="flex items-start sm:items-center gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 sm:mt-0" />
                <span>Графіки оновлюються автоматично й можуть коригуватися диспетчером НЕК «Укренерго».</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono">
                {isOfflineOrStale && (
                  <span className="inline-flex items-center gap-1 text-[#D97706] dark:text-[#F59E0B] font-sans font-medium">
                    <WifiOff className="w-3.5 h-3.5" />
                    Кеш ·
                  </span>
                )}
                <span>{formatDateTimeUk(lastUpdatedAt)}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Instant Interactive 12-Queue Matrix Selector */}
        <section className="lg:col-span-5 flex flex-col justify-between bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6">
          <div>
            <div className="flex items-baseline justify-between gap-2 pb-3.5 border-b border-[#E4E2DC] dark:border-[#232830]">
              <h2 className="text-base font-bold text-[#141619] dark:text-[#F1F3F5] font-display">
                Швидкий вибір черги
              </h2>
              <span className="text-xs font-mono text-[#D97706] dark:text-[#F59E0B] font-semibold">
                Обрана: {prefs.queue}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 gap-2">
              {availableQueues.map((qName) => {
                const row = todayAll.find((r) => r.queue === qName);
                const isSelected = qName === prefs.queue;
                const intervals = row?.intervals ?? [];
                const totalMin = intervals.reduce(
                  (acc, iv) => acc + (timeToMinutes(iv.end) - timeToMinutes(iv.start)),
                  0
                );
                const isEmerg = row?.status === 'emergency';

                return (
                  <button
                    key={qName}
                    type="button"
                    onClick={() => onSelectQueue(qName)}
                    className={`px-3 py-2.5 rounded-md border text-left transition-colors ${
                      isSelected
                        ? 'bg-[#141619] dark:bg-[#F1F3F5] border-[#141619] dark:border-[#F1F3F5] text-white dark:text-[#0C0E11]'
                        : 'bg-[#F7F6F2] dark:bg-[#0C0E11] border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] hover:border-[#D97706] dark:hover:border-[#F59E0B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-sm font-bold">{qName}</span>
                      {isEmerg && (
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-[#FCA5A5] dark:text-[#DC2626]' : 'text-[#DC2626] dark:text-[#EF4444]'
                          }`}
                        />
                      )}
                    </div>
                    <p
                      className={`text-[11px] font-mono mt-0.5 truncate ${
                        isSelected
                          ? 'text-white/75 dark:text-[#0C0E11]/75'
                          : 'text-[#5C6168] dark:text-[#8B929E]'
                      }`}
                    >
                      {row?.status === 'cancelled'
                        ? 'Скасовано'
                        : totalMin > 0
                          ? `-${formatDurationHuman(totalMin)}`
                          : 'Без відкл.'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-4 pt-3 border-t border-[#E4E2DC] dark:border-[#232830] text-xs text-[#5C6168] dark:text-[#8B929E]">
            Натисніть на будь-яку підчергу, щоб миттєво перемкнути таймер і розклад.
          </p>
        </section>
      </div>

      {/* Today & Tomorrow 24h Timelines */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <TimelineBar
          title="Сьогоднішній графік"
          dateStr={todayStr}
          schedule={todayQueue}
          isToday={true}
          now={now}
        />
        <TimelineBar
          title="Завтрашній графік"
          dateStr={tomorrowStr}
          schedule={tomorrowQueue}
          isToday={false}
          now={now}
        />
      </div>

      {/* All-Ukraine Emergency Outages Summary Strip */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E4E2DC] dark:border-[#232830]">
          <div>
            <h2 className="text-lg font-bold text-[#141619] dark:text-[#F1F3F5] font-display">
              Оперативний зріз по областях України
            </h2>
            <p className="text-xs text-[#5C6168] dark:text-[#8B929E] mt-0.5">
              {activeEmergencyRegions.length > 0
                ? `Аварійні відключення (ГАВ) зафіксовано у ${activeEmergencyRegions.length} регіон(ах) з ${emergencyAlerts.length}`
                : `Усі ${emergencyAlerts.length} регіонів працюють за плановими графіками ГПВ`}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenEmergencyMonitor}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[#E4E2DC] dark:border-[#232830] bg-[#F7F6F2] dark:bg-[#0C0E11] hover:border-[#D97706] dark:hover:border-[#F59E0B] text-[#141619] dark:text-[#F1F3F5] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Відкрити радар усіх 27 регіонів</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(activeEmergencyRegions.length > 0
            ? activeEmergencyRegions.slice(0, 8)
            : emergencyAlerts.slice(0, 8)
          ).map((alert) => (
            <button
              key={alert.region}
              type="button"
              onClick={() => onSelectRegion(alert.region)}
              className={`p-3.5 rounded-md border text-left transition-colors ${
                alert.mode === 'emergency'
                  ? 'bg-[#DC2626]/6 dark:bg-[#EF4444]/10 border-[#DC2626]/35 dark:border-[#EF4444]/35 hover:border-[#DC2626]'
                  : 'bg-[#F7F6F2] dark:bg-[#0C0E11] border-[#E4E2DC] dark:border-[#232830] hover:border-[#D97706]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span
                  className={`font-semibold ${
                    alert.mode === 'emergency'
                      ? 'text-[#DC2626] dark:text-[#EF4444]'
                      : 'text-[#D97706] dark:text-[#F59E0B]'
                  }`}
                >
                  {alert.mode === 'emergency' ? 'Аварійні (ГАВ)' : 'Планові (ГПВ)'}
                </span>
                <span className="font-mono text-[#5C6168] dark:text-[#8B929E]">
                  @{alert.sourceChannel}
                </span>
              </div>
              <p className="text-sm font-semibold text-[#141619] dark:text-[#F1F3F5] mt-1 truncate">
                {alert.region}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Detailed Queue Matrix Table for Selected Region */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#E4E2DC] dark:border-[#232830]">
          <div>
            <h2 className="text-lg font-bold text-[#141619] dark:text-[#F1F3F5] font-display">
              Таблиця черг регіону «{prefs.region}»
            </h2>
            <p className="text-xs text-[#5C6168] dark:text-[#8B929E] mt-0.5">
              Повний розклад на {todayStr} по всіх підчергах
            </p>
          </div>
          <span className="text-xs font-mono text-[#5C6168] dark:text-[#8B929E]">
            Активна: {prefs.queue}
          </span>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E4E2DC] dark:border-[#232830] text-xs text-[#5C6168] dark:text-[#8B929E]">
                <th className="py-2.5 pr-4 font-medium">Черга</th>
                <th className="py-2.5 pr-4 font-medium">Режим</th>
                <th className="py-2.5 pr-4 font-medium">Інтервали відключень</th>
                <th className="py-2.5 text-right font-medium">Тривалість</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E2DC] dark:divide-[#232830]">
              {availableQueues.map((qName) => {
                const row = todayAll.find((r) => r.queue === qName);
                const isSelected = qName === prefs.queue;
                const intervals = row?.intervals ?? [];
                const totalMin = intervals.reduce(
                  (acc, iv) => acc + (timeToMinutes(iv.end) - timeToMinutes(iv.start)),
                  0
                );

                return (
                  <tr
                    key={qName}
                    onClick={() => onSelectQueue(qName)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#D97706]/10 dark:bg-[#F59E0B]/10'
                        : 'hover:bg-[#F7F6F2] dark:hover:bg-[#0C0E11]/70'
                    }`}
                  >
                    <td className="py-2.5 pr-4 font-mono font-semibold text-[#141619] dark:text-[#F1F3F5] whitespace-nowrap">
                      {qName}
                      {isSelected && (
                        <span className="ml-2 text-[11px] font-sans font-semibold text-[#D97706] dark:text-[#F59E0B]">
                          обрана
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap text-xs font-medium">
                      {row?.status === 'emergency' ? (
                        <span className="text-[#DC2626] dark:text-[#EF4444]">Аварійні (ГАВ)</span>
                      ) : row?.status === 'cancelled' ? (
                        <span className="text-[#15803D] dark:text-[#22C55E]">Скасовано</span>
                      ) : intervals.length > 0 ? (
                        <span className="text-[#D97706] dark:text-[#F59E0B]">За графіком</span>
                      ) : (
                        <span className="text-[#15803D] dark:text-[#22C55E]">Без відключень</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-[#141619]/85 dark:text-[#F1F3F5]/85">
                      {intervals.length > 0
                        ? intervals.map((iv) => `${iv.start}–${iv.end}`).join(', ')
                        : '—'}
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs text-[#5C6168] dark:text-[#8B929E] whitespace-nowrap">
                      {totalMin > 0 ? formatDurationHuman(totalMin) : '0 хв'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
