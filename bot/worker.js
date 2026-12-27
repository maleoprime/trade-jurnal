// Сервер бота «Трейд Дневник» (Cloudflare Worker).
// Секреты задаются в Cloudflare → Settings → Variables and Secrets, в код их НЕ вписывать:
//   BOT_TOKEN       — токен бота из @BotFather (тип Secret)
//   WEBHOOK_SECRET  — любое своё слово без пробелов (тип Secret)
//   ADMIN_ID        — Telegram ID владельца (тип Text), например 2037886666
// Необязательно (тип Text): ADMIN_USERNAME (без @), JOURNAL_URL, INSTRUCTION_URL (ссылка на видеоинструкцию).

const DEF_JOURNAL = 'https://maleoprime.github.io/trade-jurnal/';

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    // 1) Один раз после настройки: открыть /setup?key=ВАШЕ_СЛОВО — бот начнёт получать сообщения
    if (url.pathname === '/setup') {
      if (!env.BOT_TOKEN || !env.WEBHOOK_SECRET) return txt('Сначала добавьте BOT_TOKEN и WEBHOOK_SECRET в настройках.', 400);
      if (url.searchParams.get('key') !== env.WEBHOOK_SECRET) return txt('Неверный key. Откройте /setup?key=ваше_слово_из_WEBHOOK_SECRET', 403);
      const r = await tg(env, 'setWebhook', { url: url.origin + '/webhook', secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message'] });
      const j = await r.json();
      return txt(j.ok ? '✅ Готово! Бот подключён. Напишите ему /start в Telegram.' : '❌ Telegram ответил: ' + (j.description || 'ошибка') + '\nПроверьте BOT_TOKEN.', j.ok ? 200 : 500);
    }
    // 2) Сюда Telegram присылает сообщения боту
    if (url.pathname === '/webhook' && req.method === 'POST') {
      if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return txt('forbidden', 403);
      try { await handle(await req.json(), env); } catch (e) { console.log('handle error', e && e.message); }
      return txt('ok');
    }
    return txt('Бот «Трейд Дневник» работает.');
  }
};

async function handle(upd, env) {
  const m = upd.message;
  if (!m || !m.from || m.chat.type !== 'private') return;
  const text = (m.text || '').trim(), from = m.from, chat = m.chat.id;
  const admin = String(env.ADMIN_ID || ''), adminNick = (env.ADMIN_USERNAME || 'teimur_tt').replace(/^@/, '');
  const journal = env.JOURNAL_URL || DEF_JOURNAL;

  if (text.startsWith('/start')) {
    const name = esc(from.first_name || 'трейдер');
    const kb = [[{ text: '📒 Открыть журнал', web_app: { url: journal } }]];
    if (env.INSTRUCTION_URL) kb.push([{ text: '🎬 Видеоинструкция', url: env.INSTRUCTION_URL }]);
    kb.push([{ text: '✉️ Написать @' + adminNick, url: 'https://t.me/' + adminNick }]);
    await send(env, chat,
      `Привет, ${name}! 👋\n\n<b>Трейд Дневник</b> — журнал трейдера: сделки и круги, сессии, спринты, отчёты для группы.\n\n` +
      `Нажми «Открыть журнал». Если увидишь «Доступ закрыт» — напиши @${esc(adminNick)} и пришли свой ID: <code>${from.id}</code>`,
      { inline_keyboard: kb });
    if (admin && String(from.id) !== admin) {
      await send(env, admin,
        `🆕 Запустил бота: ${who(from)}\nID: <code>${from.id}</code>\n\nЧтобы дать доступ — добавьте этот ID или ник в список.`);
    }
    return;
  }
  if (text === '/id') { await send(env, chat, `Ваш Telegram ID: <code>${from.id}</code>`); return; }
  await send(env, chat, 'Журнал открывается кнопкой «📒 Открыть журнал» или кнопкой меню слева от поля ввода. Команды: /start, /id');
}

function who(u) {
  const n = esc([u.first_name, u.last_name].filter(Boolean).join(' ') || 'без имени');
  return u.username ? `${n} (@${esc(u.username)})` : n;
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const txt = (s, status = 200) => new Response(s, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
function tg(env, method, body) {
  return fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}
function send(env, chat_id, text, reply_markup) {
  const b = { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true };
  if (reply_markup) b.reply_markup = reply_markup;
  return tg(env, 'sendMessage', b);
}
