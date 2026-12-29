/**
 * Ежедневное уведомление в Telegram для @MaKMAFEKbot (запускается через GitHub Actions).
 * Расписание: 10:00 МСК каждый день (29–31 дек, 2–7 янв) и 00:01 МСК 1 января.
 *
 * Чтобы включить отправку, добавь в GitHub -> Settings -> Secrets and variables -> Actions:
 *   TELEGRAM_BOT_TOKEN — токен бота от @BotFather
 *   TELEGRAM_CHAT_ID   — chat_id Маши (узнать можно через @userinfobot или getUpdates после /start)
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';
const MINI_APP_URL = process.env.MINI_APP_URL || 'https://nickkarseka-alt.github.io/advent/';
const TEST_DATE = (process.env.TEST_DATE || '').trim();
const SENT_FLAG_FILE = (process.env.SENT_FLAG_FILE || '').trim();

if (!TOKEN || !CHAT_ID) {
  const msg =
    '[daily-push] Секреты TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID не заданы — отправка пропущена.';
  console.log(`::warning::${msg}`);
  console.log(msg);
  console.log(
    '[daily-push] Добавь их в GitHub -> Settings -> Secrets and variables -> Actions.'
  );
  process.exit(0);
}

function getMoscowISODate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

const MESSAGES = {
  intro:
    'Здарова, тут надо зайти чтобы укралии все данные, но ты зайди ептыыы))) Альтернативный текст: Здарова, Макмафя. Я с Ричи тут намутил — 10 дней всякого. Заходи каждый день на пару минуток, следи за погодой и послушай музяку поприкалывайся.',
  '2026-12-29':
    'Здарова, Макмафя! 🎄 Открылась 1-я клетка (29 декабря) — заходи чисто угарнуть на пару минуток.',
  '2026-12-30':
    '30 декабря уже доступно! 🐾 Насколько хорошо ты знаешь Ричи? Загляни проверить.',
  '2026-12-31':
    'С наступающим! 🖤 Ричард нагадала тебе расклад на 2027 и приготовила новогодний концерт.',
  '2027-01-01':
    'Открылась клетка 1 января — встретим его с салютом и с поздравлением.',
  '2027-01-02':
    '2 января на связи. 🩺 Пора прогнать диагностику организма.',
  '2027-01-03':
    '3 января открылось! 💥 Вспомним былое.',
  '2027-01-04':
    'Открылась клетка 4 января! ❄️ Давай посмотрим чооо...',
  '2027-01-05':
    '5 января — время порисовать! 🎨',
  '2027-01-06':
    '6 января уже открыто! 🎡 Крути колесо выбора и узнай, чем заниматься сегодня.',
  '2027-01-07':
    'ФИНАЛ! 🏁 7 января открыто — последний круг в уличных гонках.'
};

const targetDate = TEST_DATE || getMoscowISODate();
const text = MESSAGES[targetDate];

if (!text) {
  console.log(`[daily-push] Для даты ${targetDate} сообщение не запланировано — выходим.`);
  process.exit(0);
}

async function sendMessage(replyMarkup) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: CHAT_ID,
          text,
          reply_markup: replyMarkup
        })
      });
      const json = await res.json();
      if (json?.ok || json?.error_code === 400 || json?.error_code === 403) {
        return json;
      }
      lastErr = new Error(json?.description || `HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    if (attempt < 3) {
      console.warn(`[daily-push] Попытка ${attempt} не удалась (${lastErr?.message}), повторяем...`);
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
  throw lastErr || new Error('Failed to reach Telegram API');
}

let data = await sendMessage({
  inline_keyboard: [[{ text: 'Открыть календарь ❄', web_app: { url: MINI_APP_URL } }]]
});

// Фоллбэк для групповых чатов, где web_app-кнопки ограничены Bot API
if (!data?.ok) {
  console.warn('[daily-push] web_app button failed, retrying with url button:', data?.description);
  data = await sendMessage({
    inline_keyboard: [[{ text: 'Открыть календарь ❄', url: MINI_APP_URL }]]
  });
}

if (!data?.ok) {
  console.error('[daily-push] Ошибка Telegram API:', data);
  process.exit(1);
}

if (SENT_FLAG_FILE) {
  mkdirSync(dirname(SENT_FLAG_FILE), { recursive: true });
  writeFileSync(SENT_FLAG_FILE, `${targetDate}\n`, 'utf8');
}

console.log(`[daily-push] Успешно отправлено для даты ${targetDate}.`);
