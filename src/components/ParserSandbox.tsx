import React, { useState } from 'react';
import { CheckCircle2, Play, Sparkles, Upload } from 'lucide-react';
import type {
  AppSyncState,
  NormalizedScheduleUpdate,
  RegionOperatorOption,
} from '../types/outage';

interface ParserSandboxProps {
  region: string;
  operator: string;
  regions: RegionOperatorOption[];
  onAppliedState: (state: AppSyncState & { regions: RegionOperatorOption[] }) => void;
}

const PRESET_MESSAGES = [
  {
    label: 'ДТЕК: Стабілізаційний графік',
    text: `💡 Оновлення графіків на сьогодні у Києві:\n\nЧерга 1.1: 09:00-12:30, 18:00-21:30\nЧерга 1.2: 10:00-13:30, 19:00-22:30\nЧерга 2.1: з 12:00 до 15:30, з 20:30 до 23:30\nЧерга 3.1: 08:00-11:30`,
  },
  {
    label: 'YASNO: Зміна графіка на завтра',
    text: `⚡ Уточнення на завтра для Києва. Зверніть увагу на додаткові обмеження:\n\n▪️ 1 група: з 07:00 до 11:00 та з 16:00 до 20:00\n▪️ 2 група: з 11:00 до 15:00\n▪️ 3 група: без відключень`,
  },
  {
    label: 'Укренерго: Скасування графіків',
    text: `✅ Гарна новина! За командою НЕК «Укренерго» стабілізаційні відключення на сьогодні скасовано. Графіки тимчасово не діють, світло не вимикатимуть.`,
  },
  {
    label: 'Обленерго: Аварійні (ГАВ)',
    text: `⚠️ УВАГА! Через критичне навантаження на мережу у Київській, Сумській та Дніпропетровській областях введено екстрені (аварійні) відключення електроенергії (ГАВ)! Погодинні графіки на сьогодні не діють.`,
  },
];

export const ParserSandbox: React.FC<ParserSandboxProps> = ({
  region,
  operator,
  onAppliedState,
}) => {
  const [rawText, setRawText] = useState(PRESET_MESSAGES[0].text);
  const [mode, setMode] = useState<'hybrid' | 'regex' | 'gemini'>('hybrid');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<NormalizedScheduleUpdate | null>(null);
  const [appliedNotice, setAppliedNotice] = useState(false);

  const runParse = async (applyToSchedule = false) => {
    setLoading(true);
    setError(null);
    setAppliedNotice(false);
    try {
      const res = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: rawText,
          mode,
          region,
          operator,
          applyToSchedule,
        }),
      });
      const data = (await res.json()) as {
        parsed?: NormalizedScheduleUpdate | null;
        isRelevant?: boolean;
        error?: string;
        state?: AppSyncState & { regions: RegionOperatorOption[] };
      };

      if (!res.ok) {
        throw new Error(data.error || 'Помилка запиту до парсера');
      }
      if (data.error && !data.parsed) {
        setError(data.error);
      }
      setResult(data.parsed ?? null);
      if (data.error && data.parsed) {
        setError(`Примітка: ${data.error}`);
      }
      if (applyToSchedule && data.state) {
        onAppliedState(data.state);
        setAppliedNotice(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Невідома помилка');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#13161B] border border-[#E4E2DC] dark:border-[#232830] rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E4E2DC] dark:border-[#232830]">
          <div>
            <h1 className="text-xl font-bold text-[#141619] dark:text-[#F1F3F5] font-display">
              Парсер повідомлень та нормалізація розкладу
            </h1>
            <p className="text-sm text-[#5C6168] dark:text-[#8B929E] mt-0.5">
              Перевірте роботу регулярних виразів або Gemini AI на реальних форматах постів із Telegram
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] dark:bg-[#0C0E11] rounded-lg border border-[#E4E2DC] dark:border-[#232830] self-start">
            {(
              [
                { id: 'hybrid', label: 'Гібрид (Regex + AI)' },
                { id: 'regex', label: 'Тільки Regex' },
                { id: 'gemini', label: 'Gemini AI' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mode === m.id
                    ? 'bg-[#141619] dark:bg-[#F1F3F5] text-white dark:text-[#0C0E11]'
                    : 'text-[#5C6168] dark:text-[#8B929E] hover:text-[#141619] dark:hover:text-[#F1F3F5]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#5C6168] dark:text-[#8B929E] mr-1">Приклади:</span>
          {PRESET_MESSAGES.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setRawText(preset.text);
                setResult(null);
                setAppliedNotice(false);
                setError(null);
              }}
              className="px-2.5 py-1 text-xs font-medium rounded-md border border-[#E4E2DC] dark:border-[#232830] bg-[#F7F6F2] dark:bg-[#0C0E11] text-[#141619] dark:text-[#F1F3F5] hover:border-[#D97706] dark:hover:border-[#F59E0B] transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          <div className="flex flex-col">
            <label
              htmlFor="parser-raw-input"
              className="text-xs font-medium text-[#5C6168] dark:text-[#8B929E] mb-2"
            >
              Вхідний текст із Telegram-каналу
            </label>
            <textarea
              id="parser-raw-input"
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              rows={10}
              className="w-full flex-1 p-3.5 text-sm font-sans rounded-lg bg-[#F7F6F2] dark:bg-[#0C0E11] border border-[#E4E2DC] dark:border-[#232830] text-[#141619] dark:text-[#F1F3F5] focus:outline-none focus:ring-2 focus:ring-[#D97706] resize-y"
              placeholder="Вставте текст повідомлення з графіком відключень..."
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={loading || !rawText.trim()}
                onClick={() => runParse(false)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#D97706] hover:bg-[#B45309] disabled:opacity-50 text-white transition-colors whitespace-nowrap shrink-0"
              >
                {mode === 'gemini' ? (
                  <Sparkles className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                {loading ? 'Обробка...' : 'Розібрати повідомлення'}
              </button>

              <button
                type="button"
                disabled={loading || !rawText.trim()}
                onClick={() => runParse(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md border border-[#E4E2DC] dark:border-[#232830] bg-white dark:bg-[#13161B] hover:border-[#D97706] text-[#141619] dark:text-[#F1F3F5] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Розібрати та застосувати до розкладу
              </button>
            </div>

            {error && (
              <p className="mt-3 text-xs text-[#DC2626] dark:text-[#EF4444]">{error}</p>
            )}
            {appliedNotice && (
              <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#15803D] dark:text-[#22C55E]">
                <CheckCircle2 className="w-4 h-4" />
                Оновлення додано до активного розкладу та стрічки джерел.
              </p>
            )}
          </div>

          <div className="flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#5C6168] dark:text-[#8B929E]">
                Структурований результат (JSON)
              </span>
              {result && (
                <span className="text-xs font-mono text-[#5C6168] dark:text-[#8B929E]">
                  Метод: {result.parserMethod} · Дата: {result.date}
                </span>
              )}
            </div>
            <pre className="flex-1 p-4 rounded-lg bg-[#0C0E11] text-[#F1F3F5] font-mono text-xs overflow-auto border border-[#232830] min-h-[260px] max-h-[420px]">
              {result
                ? JSON.stringify(result, null, 2)
                : 'Натисніть «Розібрати повідомлення», щоб побачити нормалізовану структуру.'}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
