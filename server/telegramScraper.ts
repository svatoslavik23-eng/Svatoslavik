import * as cheerio from 'cheerio';
import type { TelegramChannelConfig, TelegramPost } from '../src/types/outage.js';
import { parseMessageHybrid } from './parser.js';

export interface ChannelFetchResult {
  channelId: string;
  status: 'ok' | 'error';
  posts: TelegramPost[];
  error?: string;
}

/**
 * Scrapes public Telegram channel posts via Telegram's official public web preview endpoint:
 * https://t.me/s/<username>
 * Does not require MTProto user credentials for public channels.
 */
export async function fetchPublicTelegramChannel(
  channel: TelegramChannelConfig,
  useAiFallback = false
): Promise<ChannelFetchResult> {
  const cleanUsername = channel.username.replace(/^@/, '').trim();
  const url = `https://t.me/s/${encodeURIComponent(cleanUsername)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'uk-UA,uk;q=0.9,en-US;q=0.8',
      },
    });

    if (!res.ok) {
      return {
        channelId: channel.id,
        status: 'error',
        posts: [],
        error: `HTTP ${res.status} при запиті до t.me/s/${cleanUsername}`,
      };
    }

    const html = await res.text();
    const $ = cheerio.load(html);
    const messageElements = $('.tgme_widget_message_wrap .tgme_widget_message').toArray();

    if (messageElements.length === 0) {
      return {
        channelId: channel.id,
        status: 'error',
        posts: [],
        error: `Публічні пости не знайдено для @${cleanUsername} (канал приватний або недоступний).`,
      };
    }

    // Take the latest 12 messages
    const recentElements = messageElements.slice(-12).reverse();
    const posts: TelegramPost[] = [];

    for (const el of recentElements) {
      const $el = $(el);
      const dataPost = $el.attr('data-post') || `${cleanUsername}/${Date.now()}`;
      const textHtml = $el.find('.tgme_widget_message_text').html();
      if (!textHtml) continue;

      // Preserve line breaks from <br> tags
      const rawText = cheerio
        .load(textHtml.replace(/<br\s*\/?>/gi, '\n'))
        .text()
        .replace(/\u00a0/g, ' ')
        .trim();

      if (!rawText) continue;

      const publishedAt =
        $el.find('time[datetime]').attr('datetime') || new Date().toISOString();
      const postHref =
        $el.find('a.tgme_widget_message_date').attr('href') ||
        `https://t.me/${dataPost}`;

      const parsedRes = await parseMessageHybrid(rawText, {
        mode: useAiFallback ? 'hybrid' : 'regex',
        region: channel.region,
        operator: channel.operator,
        publishedAt,
        customRegex: channel.customRegex,
        keywords: channel.keywords,
      });

      posts.push({
        id: dataPost,
        channelId: channel.id,
        channelUsername: cleanUsername,
        channelTitle: channel.title,
        postUrl: postHref,
        publishedAt,
        rawText,
        parsed: parsedRes.parsed,
        isRelevant: parsedRes.isRelevant,
      });
    }

    return {
      channelId: channel.id,
      status: 'ok',
      posts,
    };
  } catch (err) {
    return {
      channelId: channel.id,
      status: 'error',
      posts: [],
      error:
        err instanceof Error
          ? err.name === 'AbortError'
            ? `Таймаут підключення до @${cleanUsername}`
            : err.message
          : 'Помилка мережі при завантаженні Telegram',
    };
  } finally {
    clearTimeout(timer);
  }
}
