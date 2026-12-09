import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { parseMessageHybrid } from './server/parser.js';
import { scheduleStore, REGION_OPERATORS } from './server/store.js';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  // API: Full state (channels, posts, aggregated schedules, region presets)
  app.get('/api/state', (_req, res) => {
    res.json(scheduleStore.getState());
  });

  // API: Regions & operators reference
  app.get('/api/regions', (_req, res) => {
    res.json({ regions: REGION_OPERATORS });
  });

  // API: Trigger live scrape & parse from public Telegram channels (t.me/s/<username>)
  app.post('/api/sync', async (req, res) => {
    try {
      const { channelId, useAiFallback } = (req.body ?? {}) as {
        channelId?: string;
        useAiFallback?: boolean;
      };
      const report = await scheduleStore.syncChannels(channelId, Boolean(useAiFallback));
      res.json({
        report,
        state: scheduleStore.getState(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Помилка синхронізації каналів',
      });
    }
  });

  // API: Parse custom Telegram post text with Regex, Gemini AI, or Hybrid mode
  app.post('/api/parse', async (req, res) => {
    try {
      const {
        text,
        mode = 'hybrid',
        region = 'Київ',
        operator = 'ДТЕК Київські електромережі',
        applyToSchedule = false,
      } = (req.body ?? {}) as {
        text?: string;
        mode?: 'regex' | 'gemini' | 'hybrid';
        region?: string;
        operator?: string;
        applyToSchedule?: boolean;
      };

      if (!text || !text.trim()) {
        res.status(400).json({ error: 'Введіть текст повідомлення для парсингу.' });
        return;
      }

      const result = await parseMessageHybrid(text, {
        mode,
        region,
        operator,
        publishedAt: new Date().toISOString(),
      });

      if (applyToSchedule && result.parsed) {
        const nowIso = new Date().toISOString();
        scheduleStore.addManualPost({
          id: `manual/${Date.now().toString(36)}`,
          channelId: 'manual-sandbox',
          channelUsername: 'manual_test',
          channelTitle: 'Тестовий імпорт / Ручне оновлення',
          postUrl: 'https://t.me',
          publishedAt: nowIso,
          rawText: text.trim(),
          parsed: result.parsed,
          isRelevant: true,
        });
      }

      res.json({
        ...result,
        state: applyToSchedule ? scheduleStore.getState() : undefined,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Помилка парсингу повідомлення',
      });
    }
  });

  // API: Channel configuration CRUD
  app.post('/api/channels', (req, res) => {
    const { username, title, region, operator, keywords, customRegex } = (req.body ?? {}) as {
      username?: string;
      title?: string;
      region?: string;
      operator?: string;
      keywords?: string[];
      customRegex?: string;
    };

    if (!username || !username.trim()) {
      res.status(400).json({ error: 'Вкажіть username Telegram-каналу.' });
      return;
    }

    const channel = scheduleStore.addChannel({
      username,
      title,
      region: region || 'Київ',
      operator: operator || 'Обленерго',
      keywords,
      customRegex,
    });

    res.status(201).json({ channel, state: scheduleStore.getState() });
  });

  app.patch('/api/channels/:id', (req, res) => {
    const updated = scheduleStore.updateChannel(req.params.id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Канал не знайдено.' });
      return;
    }
    res.json({ channel: updated, state: scheduleStore.getState() });
  });

  app.delete('/api/channels/:id', (req, res) => {
    const removed = scheduleStore.deleteChannel(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Канал не знайдено.' });
      return;
    }
    res.json({ ok: true, state: scheduleStore.getState() });
  });

  // Vite middleware in dev / static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SvitloMonitor server listening on http://localhost:${PORT}`);
  });
}

startServer();
