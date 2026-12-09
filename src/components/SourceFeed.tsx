import React, { useMemo, useState } from 'react';
import { ExternalLink, MessageSquareText, Search } from 'lucide-react';
import type { OutageStatusType, TelegramPost } from '../types/outage';
import { formatDateTimeUk } from '../utils/scheduleEngine';

interface SourceFeedProps {
  posts: TelegramPost[];
  selectedQueue: string;
}

type StatusFilter = 'all' | OutageStatusType;

export const SourceFeed: React.FC<SourceFeedProps> = ({ posts, selectedQueue }) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const channels = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of posts) {
      map.set(p.channelUsername, p.channelTitle);
    }
    return [...map.entries()];
  }, [posts]);

  const filtered = useMemo(() => {
    return posts.filter((post) => {
      if (statusFilter !== 'all' && post.parsed?.status !== statusFilter) {
        return false;
      }
      if (channelFilter !== 'all' && post.channelUsername !== channelFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          post.rawText.toLowerCase().includes(q) ||
          post.channelTitle.toLowerCase().includes(q) ||
          post.channelUsername.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [posts, statusFilter, channelFilter, searchQuery]);

  const statusLabels: Record<OutageStatusType, { label: string; colorClass: string }> = {
    planned: {
      label: 'Плановий графік',
      colorClass: 'text-[#D97706] dark:text-[#F59E0B]',
    },
    emergency: {
      label: 'Аварійне відключення',
      colorClass: 'text-[#DC2626] dark:text-[#EF4444]',
    },
    cancelled: {
      label: 'Скасовано',
      colorClass: 'text-[#15803D] dark:text-[#22C55E]',
    },
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#141619] dark:text-[#F1F3F5] font-display">
              Стрічка повідомлень із Telegram-каналів
            </h1>
            <p className="text-sm text-[#5C6168] dark:text-[#8B929E] mt-0.5">
              Останні спарсені пости з джерел обленерго та НЕК «Укренерго»
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] dark:bg-[#0C0E11] rounded-lg border border-[#E4E2DC] dark:border-[#232830]">
              {(
                [
                  { id: 'all', label: 'Усі' },
                  { id: 'planned', label: 'Планові' },
                  { id: 'emergency', label: 'Аварійні' },
                  { id: 'cancelled', label: 'Скасування' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-[#141619] dark:bg-[#F1F3F5] text-white dark:text-[#0C0E11]'
                      : 'text-[#5C6168] dark:text-[#8B929E] hover:text-[#141619] dark:hover:text-[#F1F3F5]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              aria-label="Фільтр за каналом"
              className="h-9 px-3 text-xs font-medium rounded-lg bg-[#F7F6F2] dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            >
              <option value="all">Усі канали</option>
              {channels.map(([username, title]) => (
                <option key={username} value={username}>
                  {title} (@{username})
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#5C6168] dark:text-[#8B929E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Пошук у тексті..."
                className="h-9 pl-8 pr-3 text-xs rounded-lg bg-[#F7F6F2] dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] placeholder:text-[#5C6168] dark:placeholder:text-[#8B929E] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
              />
            </div>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-10 text-center">
          <MessageSquareText className="w-8 h-8 text-[#5C6168] dark:text-[#8B929E] mx-auto mb-3" />
          <p className="text-sm font-medium text-[#141619] dark:text-[#F1F3F5]">
            Повідомлень за обраним фільтром не знайдено
          </p>
          <p className="text-xs text-[#5C6168] dark:text-[#8B929E] mt-1">
            Змініть фільтри або натисніть «Оновити зараз» у верхній панелі для синхронізації.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((post) => {
            const parsed = post.parsed;
            const matchingQueue = parsed?.queues.find(
              (q) => q.queue === selectedQueue || q.queue === 'all'
            );

            return (
              <article
                key={post.id}
                className="bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E4E2DC] dark:border-[#232830]">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6168] dark:text-[#8B929E]">
                    <span className="font-semibold text-[#141619] dark:text-[#F1F3F5]">
                      {post.channelTitle}
                    </span>
                    <span className="font-mono">@{post.channelUsername}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatDateTimeUk(post.publishedAt)}</span>
                    {parsed && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${statusLabels[parsed.status].colorClass}`}>
                          {statusLabels[parsed.status].label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Парсер:{' '}
                          {parsed.parserMethod === 'gemini'
                            ? 'Gemini AI'
                            : parsed.parserMethod === 'hybrid'
                              ? 'Гібрид AI+Regex'
                              : 'Regex'}
                        </span>
                      </>
                    )}
                  </div>

                  <a
                    href={post.postUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97706] dark:text-[#F59E0B] hover:underline whitespace-nowrap shrink-0"
                  >
                    Оригінал у Telegram
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                <p className="mt-3 text-sm text-[#141619]/90 dark:text-[#F1F3F5]/90 whitespace-pre-line leading-relaxed">
                  {post.rawText}
                </p>

                {parsed && (
                  <div className="mt-4 pt-3 border-t border-[#E4E2DC] dark:border-[#232830] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-[#5C6168] dark:text-[#8B929E]">
                      <span className="font-semibold text-[#141619] dark:text-[#F1F3F5]">
                        Розпізнано ({parsed.date}, {parsed.region}):
                      </span>{' '}
                      {parsed.summary}
                    </div>
                    {matchingQueue && (
                      <div className="font-mono text-[#141619] dark:text-[#F1F3F5]">
                        Черга {selectedQueue}:{' '}
                        {matchingQueue.intervals.length > 0
                          ? matchingQueue.intervals.map((iv) => `${iv.start}–${iv.end}`).join(', ')
                          : parsed.status === 'cancelled'
                            ? 'відключення скасовано'
                            : 'без інтервалів'}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
