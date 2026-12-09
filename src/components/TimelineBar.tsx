import React, { useState } from 'react';
import { AlertTriangle, Clock, Zap, ZapOff } from 'lucide-react';
import type { DayQueueSchedule } from '../types/outage';
import {
  build24HourSegments,
  formatDateUk,
  formatDurationHuman,
  getKyivNowParts,
  timeToMinutes,
} from '../utils/scheduleEngine';

interface TimelineBarProps {
  title: string;
  dateStr: string;
  schedule: DayQueueSchedule | undefined;
  isToday: boolean;
  now: Date;
}

export const TimelineBar: React.FC<TimelineBarProps> = ({
  title,
  dateStr,
  schedule,
  isToday,
  now,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const segments = build24HourSegments(schedule);
  const { minutesSinceMidnight } = getKyivNowParts(now);
  const nowPercent = Math.min(100, Math.max(0, (minutesSinceMidnight / 1440) * 100));

  const intervals = schedule?.intervals ?? [];
  const outageMinutes = intervals.reduce(
    (sum, iv) => sum + (timeToMinutes(iv.end) - timeToMinutes(iv.start)),
    0
  );
  const powerMinutes = 1440 - outageMinutes;

  const statusLabel =
    schedule?.status === 'cancelled'
      ? 'Графіки скасовано'
      : schedule?.status === 'emergency'
        ? 'Аварійний режим (ГАВ)'
        : schedule?.isApproximate
          ? 'Попередній прогноз'
          : intervals.length > 0
            ? 'Офіційний графік'
            : 'Без відключень';

  return (
    <section className="flex flex-col justify-between bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6">
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#E4E2DC] dark:border-[#232830]">
          <div>
            <h2 className="text-lg font-bold text-[#141619] dark:text-[#F1F3F5] font-display">
              {title}
            </h2>
            <p className="text-xs text-[#5C6168] dark:text-[#8B929E] mt-0.5 capitalize">
              {formatDateUk(dateStr)}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            {schedule?.status === 'emergency' ? (
              <span className="inline-flex items-center gap-1.5 text-[#DC2626] dark:text-[#EF4444]">
                <AlertTriangle className="w-3.5 h-3.5" />
                {statusLabel}
              </span>
            ) : schedule?.isApproximate ? (
              <span className="inline-flex items-center gap-1.5 text-[#D97706] dark:text-[#F59E0B]">
                <Clock className="w-3.5 h-3.5" />
                {statusLabel}
              </span>
            ) : schedule?.status === 'cancelled' || intervals.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 text-[#15803D] dark:text-[#22C55E]">
                <Zap className="w-3.5 h-3.5" />
                {statusLabel}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#141619] dark:text-[#F1F3F5]">
                <Clock className="w-3.5 h-3.5 text-[#D97706] dark:text-[#F59E0B]" />
                {statusLabel}
              </span>
            )}
          </div>
        </div>

        {schedule?.isApproximate && schedule.note && (
          <p className="mt-3 text-xs text-[#B45309] dark:text-[#F59E0B]">
            {schedule.note}
          </p>
        )}

        {/* 24h Precision Bar */}
        <div className="mt-5">
          <div className="relative h-9 w-full rounded-md overflow-hidden bg-[#F7F6F2] dark:bg-[#0C0E11] flex border border-[#E4E2DC] dark:border-[#232830]">
            {segments.map((seg, idx) => {
              const widthPct = ((seg.endMin - seg.startMin) / 1440) * 100;
              const isOutage = seg.type !== 'on';
              const bgClass =
                seg.type === 'emergency'
                  ? 'bg-[#DC2626]/85 dark:bg-[#EF4444]/80 hover:bg-[#DC2626]'
                  : seg.type === 'planned'
                    ? 'bg-[#D97706]/85 dark:bg-[#F59E0B]/80 hover:bg-[#B45309]'
                    : 'bg-[#15803D]/15 dark:bg-[#22C55E]/15 hover:bg-[#15803D]/25';

              return (
                <div
                  key={`${seg.startMin}-${seg.endMin}`}
                  style={{ width: `${widthPct}%` }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={`relative h-full transition-colors duration-150 ${bgClass} ${
                    idx > 0 ? 'border-l border-white/50 dark:border-[#0C0E11]/60' : ''
                  }`}
                  title={`${seg.startLabel} – ${seg.endLabel}: ${isOutage ? 'Відключення' : 'Світло є'}`}
                />
              );
            })}

            {isToday && (
              <div
                style={{ left: `${nowPercent}%` }}
                className="absolute top-0 bottom-0 w-0.5 bg-[#141619] dark:bg-[#F1F3F5] pointer-events-none z-10"
                title="Поточний час"
              />
            )}
          </div>

          <div className="flex justify-between text-[11px] font-mono text-[#5C6168] dark:text-[#8B929E] mt-1.5 select-none">
            <span>00:00</span>
            <span>04:00</span>
            <span>08:00</span>
            <span>12:00</span>
            <span>16:00</span>
            <span>20:00</span>
            <span>24:00</span>
          </div>

          <div className="h-5 mt-2 text-xs text-[#5C6168] dark:text-[#8B929E] font-mono">
            {hoveredIdx !== null && segments[hoveredIdx] ? (
              <span>
                {segments[hoveredIdx].startLabel} – {segments[hoveredIdx].endLabel}{' '}
                <span aria-hidden="true">·</span>{' '}
                {segments[hoveredIdx].type === 'on' ? 'Світло є' : 'Відключення'} (
                {formatDurationHuman(segments[hoveredIdx].endMin - segments[hoveredIdx].startMin)})
              </span>
            ) : (
              <span className="font-sans">
                Наведіть курсор на шкалу, щоб побачити точний інтервал
              </span>
            )}
          </div>
        </div>

        {/* Outage Windows List */}
        <div className="mt-4 pt-4 border-t border-[#E4E2DC] dark:border-[#232830]">
          {schedule?.status === 'cancelled' ? (
            <p className="text-sm text-[#15803D] dark:text-[#22C55E]">
              Відключення скасовано. Електропостачання без обмежень.
            </p>
          ) : intervals.length === 0 ? (
            <p className="text-sm text-[#5C6168] dark:text-[#8B929E]">
              {schedule?.status === 'emergency'
                ? 'Застосовано екстрені відключення без фіксованих годин.'
                : 'Запланованих інтервалів відключення для цієї черги немає.'}
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#5C6168] dark:text-[#8B929E]">
                Часові вікна відключень ({intervals.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {intervals.map((iv) => {
                  const dur = timeToMinutes(iv.end) - timeToMinutes(iv.start);
                  return (
                    <div
                      key={`${iv.start}-${iv.end}`}
                      className="flex items-center justify-between px-3 py-2 rounded-md bg-[#F7F6F2] dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-sm"
                    >
                      <span className="inline-flex items-center gap-2 font-mono font-medium text-[#141619] dark:text-[#F1F3F5]">
                        <ZapOff className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#EF4444] shrink-0" />
                        {iv.start} – {iv.end}
                      </span>
                      <span className="text-xs text-[#5C6168] dark:text-[#8B929E] font-mono">
                        {formatDurationHuman(dur)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer Totals */}
      <div className="mt-5 pt-3 border-t border-[#E4E2DC] dark:border-[#232830] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6168] dark:text-[#8B929E]">
        <span>
          Зі світлом:{' '}
          <strong className="font-mono text-[#15803D] dark:text-[#22C55E]">
            {formatDurationHuman(powerMinutes)}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Без світла:{' '}
          <strong className="font-mono text-[#DC2626] dark:text-[#EF4444]">
            {formatDurationHuman(outageMinutes)}
          </strong>
        </span>
        {schedule?.sourceChannel && (
          <>
            <span aria-hidden="true">·</span>
            <a
              href={schedule.sourceUrl || `https://t.me/${schedule.sourceChannel}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#D97706] dark:hover:text-[#F59E0B] underline underline-offset-2 font-mono"
            >
              @{schedule.sourceChannel}
            </a>
          </>
        )}
      </div>
    </section>
  );
};
