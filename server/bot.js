// ===== WEXIS ADMIN TELEGRAM BOT =====
// Set BOT_TOKEN and ADMIN_ID in environment variables on Render
const BOT_TOKEN = process.env.BOT_TOKEN || 'NOT_SET';
const ADMIN_ID = process.env.ADMIN_ID || 'NOT_SET';

const https = require('https');
const { getDB, save, initDB } = require('./database');

const API = `https://api.telegram.org/bot${BOT_TOKEN}`;

// ===== TELEGRAM API =====
function tgRequest(method, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const url = new URL(`${API}/${method}`);
    const opts = { method: 'POST', hostname: url.hostname, path: url.pathname, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } };
    const req = https.request(opts, (res) => { let d = ''; res.on('data', c => d += c); res.on('end', () => resolve(JSON.parse(d))); });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function sendMsg(chatId, text, opts = {}) {
  return tgRequest('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', ...opts });
}

// ===== COMMANDS =====
async function handleMessage(msg) {
  const chatId = String(msg.chat.id);
  const text = msg.text || '';

  // Only admin
  if (chatId !== String(ADMIN_ID)) {
    return sendMsg(chatId, '⛔ Доступ запрещён.');
  }

  const cmd = text.split(' ')[0].toLowerCase();
  const args = text.split(' ').slice(1);

  switch (cmd) {
    case '/start':
    case '/help':
      return sendMsg(chatId, `
<b>🎮 Wexis Admin Bot</b>

<b>Команды:</b>
/stats — Статистика
/users — Список пользователей
/user [username] — Инфо о юзере
/keys — Свободные ключи (кол-во)
/genkeys [кол-во] [план] — Генерация ключей
/getkeys [план] [кол-во] — Показать свободные ключи
/resetuser [username] — Сбросить HWID юзера
/banuser [username] — Забанить (удалить подписку)
/deluser [username] — Удалить юзера
      `);

    case '/stats':
      return handleStats(chatId);
    case '/users':
      return handleUsers(chatId);
    case '/user':
      return handleUser(chatId, args[0]);
    case '/keys':
      return handleKeysCount(chatId);
    case '/genkeys':
      return handleGenKeys(chatId, parseInt(args[0]), args[1]);
    case '/getkeys':
      return handleGetKeys(chatId, args[0], parseInt(args[1]) || 10);
    case '/resetuser':
      return handleResetUser(chatId, args[0]);
    case '/banuser':
      return handleBanUser(chatId, args[0]);
    case '/deluser':
      return handleDelUser(chatId, args[0]);
    default:
      return sendMsg(chatId, '❓ Неизвестная команда. /help');
  }
}

async function handleStats(chatId) {
  const db = getDB();
  const totalUsers = db.exec("SELECT COUNT(*) FROM users")[0]?.values[0][0] || 0;
  const activeUsers = db.exec("SELECT COUNT(*) FROM users WHERE plan IS NOT NULL")[0]?.values[0][0] || 0;
  const totalKeys = db.exec("SELECT COUNT(*) FROM keys")[0]?.values[0][0] || 0;
  const usedKeys = db.exec("SELECT COUNT(*) FROM keys WHERE used_by IS NOT NULL")[0]?.values[0][0] || 0;
  const free30 = db.exec("SELECT COUNT(*) FROM keys WHERE plan='30' AND used_by IS NULL")[0]?.values[0][0] || 0;
  const free90 = db.exec("SELECT COUNT(*) FROM keys WHERE plan='90' AND used_by IS NULL")[0]?.values[0][0] || 0;
  const freeLt = db.exec("SELECT COUNT(*) FROM keys WHERE plan='lifetime' AND used_by IS NULL")[0]?.values[0][0] || 0;

  return sendMsg(chatId, `
<b>📊 Статистика Wexis</b>

👥 Пользователей: <b>${totalUsers}</b>
✅ С подпиской: <b>${activeUsers}</b>

🔑 Всего ключей: <b>${totalKeys}</b>
✅ Использовано: <b>${usedKeys}</b>
🆓 Свободных: <b>${totalKeys - usedKeys}</b>

<b>Свободные по планам:</b>
  30 дней: ${free30}
  90 дней: ${free90}
  Навсегда: ${freeLt}
  `);
}

async function handleUsers(chatId) {
  const db = getDB();
  const r = db.exec("SELECT username, plan, created_at FROM users ORDER BY id DESC LIMIT 20");
  if (!r.length || !r[0].values.length) return sendMsg(chatId, 'Пользователей нет.');
  const list = r[0].values.map(v => `• <b>${v[0]}</b> — ${v[1] || 'нет подписки'} (${v[2]?.split('T')[0] || ''})`).join('\n');
  return sendMsg(chatId, `<b>👥 Последние 20 юзеров:</b>\n\n${list}`);
}

async function handleUser(chatId, username) {
  if (!username) return sendMsg(chatId, '❌ Укажи username: /user darkplayer');
  const db = getDB();
  const r = db.exec("SELECT * FROM users WHERE username='" + username.replace(/'/g, "''") + "'");
  if (!r.length || !r[0].values.length) return sendMsg(chatId, '❌ Юзер не найден.');
  const u = {}; r[0].columns.forEach((c, i) => u[c] = r[0].values[0][i]);
  return sendMsg(chatId, `
<b>👤 ${u.username}</b>

ID: ${u.id}
Email: ${u.email}
HWID: <code>${u.hwid || '—'}</code>
План: ${u.plan || 'нет'}
Истекает: ${u.plan_expires || '—'}
Сбросов HWID: ${u.hwid_resets}
Регистрация: ${u.created_at}
Последний вход: ${u.last_login || '—'}
  `);
}

async function handleKeysCount(chatId) {
  const db = getDB();
  const free = db.exec("SELECT plan, COUNT(*) as c FROM keys WHERE used_by IS NULL GROUP BY plan");
  if (!free.length) return sendMsg(chatId, 'Свободных ключей нет.');
  const list = free[0].values.map(v => `  ${v[0] === 'lifetime' ? 'Навсегда' : v[0] + ' дней'}: <b>${v[1]}</b>`).join('\n');
  return sendMsg(chatId, `<b>🔑 Свободные ключи:</b>\n\n${list}`);
}

async function handleGenKeys(chatId, count, plan) {
  if (!count || !plan) return sendMsg(chatId, '❌ Формат: /genkeys 50 30\nПланы: 30, 90, lifetime, reset');
  if (!['30', '90', 'lifetime', 'reset'].includes(plan)) return sendMsg(chatId, '❌ План: 30, 90, lifetime или reset');
  if (count > 500) count = 500;

  const db = getDB();
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let added = 0;
  for (let i = 0; i < count; i++) {
    let code = plan === 'reset' ? 'RESET-' : 'WEXIS-';
    for (let j = 0; j < 8; j++) code += chars[Math.floor(Math.random() * chars.length)];
    try { db.run("INSERT INTO keys (code, plan) VALUES (?, ?)", [code, plan]); added++; } catch {}
  }
  save();
  return sendMsg(chatId, `✅ Сгенерировано <b>${added}</b> ключей (${plan})`);
}

async function handleGetKeys(chatId, plan, count) {
  if (!plan) return sendMsg(chatId, '❌ Формат: /getkeys 30 10\nПланы: 30, 90, lifetime');
  const db = getDB();
  const r = db.exec(`SELECT code FROM keys WHERE plan='${plan}' AND used_by IS NULL LIMIT ${Math.min(count, 50)}`);
  if (!r.length || !r[0].values.length) return sendMsg(chatId, '❌ Нет свободных ключей для этого плана.');
  const list = r[0].values.map(v => `<code>${v[0]}</code>`).join('\n');
  return sendMsg(chatId, `<b>🔑 Ключи (${plan}):</b>\n\n${list}`);
}

async function handleResetUser(chatId, username) {
  if (!username) return sendMsg(chatId, '❌ /resetuser username');
  const db = getDB();
  const c = '0123456789ABCDEF'; let h = 'WX-'; for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) h += c[Math.floor(Math.random() * 16)]; if (i < 3) h += '-'; }
  db.run("UPDATE users SET hwid='" + h + "' WHERE username='" + username.replace(/'/g, "''") + "'");
  save();
  return sendMsg(chatId, `✅ HWID сброшен для <b>${username}</b>\nНовый: <code>${h}</code>`);
}

async function handleBanUser(chatId, username) {
  if (!username) return sendMsg(chatId, '❌ /banuser username');
  const db = getDB();
  db.run("UPDATE users SET plan=NULL, plan_expires=NULL WHERE username='" + username.replace(/'/g, "''") + "'");
  save();
  return sendMsg(chatId, `✅ Подписка удалена у <b>${username}</b>`);
}

async function handleDelUser(chatId, username) {
  if (!username) return sendMsg(chatId, '❌ /deluser username');
  const db = getDB();
  db.run("DELETE FROM users WHERE username='" + username.replace(/'/g, "''") + "'");
  save();
  return sendMsg(chatId, `✅ Юзер <b>${username}</b> удалён`);
}

// ===== POLLING =====
let offset = 0;

async function poll() {
  try {
    const res = await tgRequest('getUpdates', { offset, timeout: 30 });
    if (res.ok && res.result.length) {
      for (const update of res.result) {
        offset = update.update_id + 1;
        if (update.message) await handleMessage(update.message);
      }
    }
  } catch (e) {
    console.error('Bot poll error:', e.message);
  }
  setTimeout(poll, 500);
}

// ===== START =====
async function startBot() {
  if (BOT_TOKEN === 'NOT_SET') {
    console.log('  Bot: Token not set. Set BOT_TOKEN env var.');
    return;
  }
  await initDB();
  console.log('  Bot started.');
  poll();
}

module.exports = { startBot };

// If run directly
if (require.main === module) {
  startBot();
}
