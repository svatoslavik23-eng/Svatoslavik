import React, { useState } from 'react';
import { Edit3, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import type {
  AppSyncState,
  RegionOperatorOption,
  TelegramChannelConfig,
} from '../types/outage';

interface ChannelAdminProps {
  channels: TelegramChannelConfig[];
  regions: RegionOperatorOption[];
  onStateChange: (state: AppSyncState & { regions: RegionOperatorOption[] }) => void;
  onSyncChannel: (channelId: string) => Promise<void>;
  syncingChannelId: string | null;
}

export const ChannelAdmin: React.FC<ChannelAdminProps> = ({
  channels,
  regions,
  onStateChange,
  onSyncChannel,
  syncingChannelId,
}) => {
  const [username, setUsername] = useState('');
  const [title, setTitle] = useState('');
  const [region, setRegion] = useState(regions[0]?.region || 'Київ');
  const [operator, setOperator] = useState(regions[0]?.operator || 'ДТЕК Київські електромережі');
  const [keywordsText, setKeywordsText] = useState('графік, відключен, черга, група');
  const [customRegex, setCustomRegex] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editKeywords, setEditKeywords] = useState('');
  const [editRegex, setEditRegex] = useState('');

  const handleRegionChange = (nextRegion: string) => {
    setRegion(nextRegion);
    const match = regions.find((r) => r.region === nextRegion);
    if (match) setOperator(match.operator);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim().replace(/^@/, ''),
          title: title.trim() || undefined,
          region,
          operator,
          keywords: keywordsText
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean),
          customRegex: customRegex.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        state?: AppSyncState & { regions: RegionOperatorOption[] };
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Не вдалося додати канал');
      if (data.state) onStateChange(data.state);
      setUsername('');
      setTitle('');
      setCustomRegex('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Помилка збереження');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleEnabled = async (ch: TelegramChannelConfig) => {
    const res = await fetch(`/api/channels/${ch.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !ch.enabled }),
    });
    const data = (await res.json()) as {
      state?: AppSyncState & { regions: RegionOperatorOption[] };
    };
    if (res.ok && data.state) onStateChange(data.state);
  };

  const startEdit = (ch: TelegramChannelConfig) => {
    setEditingId(ch.id);
    setEditKeywords(ch.keywords.join(', '));
    setEditRegex(ch.customRegex || '');
  };

  const saveEdit = async (id: string) => {
    const res = await fetch(`/api/channels/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        keywords: editKeywords
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
        customRegex: editRegex.trim(),
      }),
    });
    const data = (await res.json()) as {
      state?: AppSyncState & { regions: RegionOperatorOption[] };
    };
    if (res.ok && data.state) {
      onStateChange(data.state);
      setEditingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/channels/${id}`, { method: 'DELETE' });
    const data = (await res.json()) as {
      state?: AppSyncState & { regions: RegionOperatorOption[] };
    };
    if (res.ok && data.state) onStateChange(data.state);
  };

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6">
        <div className="pb-4 border-b border-[#E4E2DC] dark:border-[#232830]">
          <h1 className="text-xl font-bold text-[#141619] dark:text-[#F1F3F5] font-display">
            Керування Telegram-каналами та правилами парсингу
          </h1>
          <p className="text-sm text-[#5C6168] dark:text-[#8B929E] mt-0.5">
            Додавайте публічні канали обленерго, налаштовуйте ключові слова фільтрації та власні регулярні вирази
          </p>
        </div>

        <form onSubmit={handleAdd} className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#5C6168] dark:text-[#8B929E] mb-1">
              Username каналу (публічний)
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="наприклад: dtek_ua або Ukrenergo"
              className="w-full h-10 px-3 text-sm rounded-lg bg-[#F7F6F2] dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C6168] dark:text-[#8B929E] mb-1">
              Відображувана назва
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ДТЕК / Обленерго"
              className="w-full h-10 px-3 text-sm rounded-lg bg-[#F7F6F2] dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C6168] dark:text-[#8B929E] mb-1">
              Регіон
            </label>
            <select
              value={region}
              onChange={(e) => handleRegionChange(e.target.value)}
              className="w-full h-10 px-3 text-sm rounded-lg bg-[#F7F6F2] dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            >
              {regions.map((r) => (
                <option key={r.region} value={r.region}>
                  {r.region}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#5C6168] dark:text-[#8B929E] mb-1">
              Ключові слова (через кому)
            </label>
            <input
              type="text"
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
              className="w-full h-10 px-3 text-sm rounded-lg bg-[#F7F6F2] dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#5C6168] dark:text-[#8B929E] mb-1">
              Додатковий Regex-шаблон (опційно, групи захоплення: $1 — черга, $2 — інтервали)
            </label>
            <input
              type="text"
              value={customRegex}
              onChange={(e) => setCustomRegex(e.target.value)}
              placeholder="Напр.: Група\s+(\d\.\d):\s*(.+)"
              className="w-full h-10 px-3 text-sm font-mono rounded-lg bg-[#F7F6F2] dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting || !username.trim()}
              className="inline-flex items-center gap-2 h-10 px-4 text-xs font-semibold rounded-md bg-[#D97706] hover:bg-[#B45309] disabled:opacity-50 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {submitting ? 'Додавання...' : 'Додати канал'}
            </button>
          </div>
        </form>

        {error && <p className="mt-3 text-xs text-[#DC2626] dark:text-[#EF4444]">{error}</p>}
      </section>

      <section className="bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6">
        <h2 className="text-lg font-bold text-[#141619] dark:text-[#F1F3F5] font-display pb-4 border-b border-[#E4E2DC] dark:border-[#232830]">
          Активні джерела моніторингу ({channels.length})
        </h2>

        <div className="divide-y divide-[#E4E2DC] dark:divide-[#232830]">
          {channels.map((ch) => {
            const isEditing = editingId === ch.id;
            const isSyncing = syncingChannelId === ch.id;

            return (
              <div key={ch.id} className="py-4 flex flex-col gap-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#141619] dark:text-[#F1F3F5]">
                        {ch.title}
                      </span>
                      <a
                        href={`https://t.me/s/${ch.username}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-mono text-[#D97706] dark:text-[#F59E0B] hover:underline"
                      >
                        @{ch.username}
                      </a>
                      <span aria-hidden="true" className="text-[#5C6168] dark:text-[#8B929E]">
                        ·
                      </span>
                      <span className="text-xs text-[#5C6168] dark:text-[#8B929E]">
                        {ch.region}
                      </span>
                      <span aria-hidden="true" className="text-[#5C6168] dark:text-[#8B929E]">
                        ·
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          ch.lastStatus === 'ok'
                            ? 'text-[#15803D] dark:text-[#22C55E]'
                            : ch.lastStatus === 'error'
                              ? 'text-[#DC2626] dark:text-[#EF4444]'
                              : 'text-[#5C6168] dark:text-[#8B929E]'
                        }`}
                      >
                        {ch.lastStatus === 'ok'
                          ? 'Синхронізовано'
                          : ch.lastStatus === 'cached'
                            ? 'Використано кеш'
                            : ch.lastStatus === 'error'
                              ? 'Помилка джерела'
                              : 'Очікує перевірки'}
                      </span>
                    </div>

                    <p className="text-xs text-[#5C6168] dark:text-[#8B929E] mt-1">
                      Ключові слова: {ch.keywords.join(', ')}
                      {ch.customRegex ? ` · Regex: ${ch.customRegex}` : ''}
                    </p>
                    {ch.lastError && (
                      <p className="text-xs text-[#D97706] dark:text-[#F59E0B] mt-1">
                        Примітка джерела: {ch.lastError}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleEnabled(ch)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                        ch.enabled
                          ? 'border-[#15803D]/40 bg-[#15803D]/10 text-[#15803D] dark:text-[#22C55E]'
                          : 'border-[#E4E2DC] dark:border-[#232830] bg-[#F7F6F2] dark:bg-[#0C0E11] text-[#5C6168] dark:text-[#8B929E]'
                      }`}
                    >
                      {ch.enabled ? 'Увімкнено' : 'Вимкнено'}
                    </button>

                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => onSyncChannel(ch.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#E4E2DC] dark:border-[#232830] hover:border-[#D97706] text-[#141619] dark:text-[#F1F3F5] transition-colors whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      Перевірити
                    </button>

                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : startEdit(ch))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-[#E4E2DC] dark:border-[#232830] hover:border-[#D97706] text-[#141619] dark:text-[#F1F3F5] transition-colors"
                      title="Редагувати правила"
                    >
                      {isEditing ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                      Правила
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(ch.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#E4E2DC] dark:border-[#232830] hover:border-[#DC2626] hover:text-[#DC2626] dark:hover:text-[#EF4444] text-[#5C6168] dark:text-[#8B929E] transition-colors"
                      title="Видалити канал"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="p-3.5 rounded-md bg-[#F7F6F2] dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#5C6168] dark:text-[#8B929E] mb-1">
                        Ключові слова
                      </label>
                      <input
                        type="text"
                        value={editKeywords}
                        onChange={(e) => setEditKeywords(e.target.value)}
                        className="w-full h-9 px-3 text-xs rounded-md bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#5C6168] dark:text-[#8B929E] mb-1">
                        Кастомний Regex
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editRegex}
                          onChange={(e) => setEditRegex(e.target.value)}
                          className="flex-1 h-9 px-3 text-xs font-mono rounded-md bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5]"
                        />
                        <button
                          type="button"
                          onClick={() => saveEdit(ch.id)}
                          className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-md bg-[#D97706] hover:bg-[#B45309] text-white"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Зберегти
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
