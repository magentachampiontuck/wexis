const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDB, save } = require('../database');
const { JWT_SECRET } = require('./auth');

const router = express.Router();

function auth(req, res, next) {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) return res.status(401).json({ error: 'Не авторизован' });
  try { req.userId = jwt.verify(h.split(' ')[1], JWT_SECRET).id; next(); }
  catch { return res.status(401).json({ error: 'Токен истёк' }); }
}

function getUser(id) {
  const db = getDB();
  const r = db.exec("SELECT id,username,email,hwid,plan,plan_expires,hwid_resets,created_at,last_login FROM users WHERE id=" + id);
  if (!r.length || !r[0].values.length) return null;
  const u = {}; r[0].columns.forEach((c,i) => u[c] = r[0].values[0][i]); return u;
}

router.get('/me', auth, (req, res) => {
  const user = getUser(req.userId);
  if (!user) return res.status(404).json({ error: 'Не найден' });
  // Check expiry
  if (user.plan && user.plan !== 'lifetime' && user.plan_expires) {
    if (new Date(user.plan_expires) < new Date()) {
      const db = getDB();
      db.run("UPDATE users SET plan=NULL, plan_expires=NULL WHERE id=?", [user.id]);
      save(); user.plan = null; user.plan_expires = null;
    }
  }
  res.json({ user });
});

router.post('/activate', auth, (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: 'Введите ключ' });
  const db = getDB();
  const r = db.exec("SELECT * FROM keys WHERE code='" + code.toUpperCase().trim().replace(/'/g,"''") + "' AND used_by IS NULL");
  if (!r.length || !r[0].values.length) return res.status(400).json({ error: 'Ключ недействителен или использован' });
  const key = {}; r[0].columns.forEach((c,i) => key[c] = r[0].values[0][i]);

  let expires = null;
  if (key.plan === '30') expires = new Date(Date.now() + 30*86400000).toISOString();
  else if (key.plan === '90') expires = new Date(Date.now() + 90*86400000).toISOString();

  db.run("UPDATE keys SET used_by=?, used_at=datetime('now') WHERE id=?", [req.userId, key.id]);
  db.run("UPDATE users SET plan=?, plan_expires=? WHERE id=?", [key.plan, expires, req.userId]);
  save();
  res.json({ success: true, message: 'Ключ активирован!', user: getUser(req.userId) });
});

router.post('/reset-hwid', auth, (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: 'Введите ключ сброса HWID' });
  const db = getDB();
  // Check for RESET key
  const r = db.exec("SELECT * FROM keys WHERE code='" + code.toUpperCase().trim().replace(/'/g,"''") + "' AND plan='reset' AND used_by IS NULL");
  if (!r.length || !r[0].values.length) return res.status(400).json({ error: 'Ключ сброса недействителен или уже использован' });
  const key = {}; r[0].columns.forEach((c,i) => key[c] = r[0].values[0][i]);

  // Mark key as used
  db.run("UPDATE keys SET used_by=?, used_at=datetime('now') WHERE id=?", [req.userId, key.id]);
  // Clear HWID
  db.run("UPDATE users SET hwid=NULL WHERE id=?", [req.userId]);
  save();
  res.json({ success: true, message: 'HWID сброшен. При следующем запуске лаунчера привяжется новый.' });
});

// Launcher calls this to bind HWID (from motherboard)
router.post('/bind-hwid', auth, (req, res) => {
  const { hwid } = req.body;
  if (!hwid) return res.status(400).json({ error: 'HWID не передан' });
  const user = getUser(req.userId);
  if (!user) return res.status(404).json({ error: 'Не найден' });
  
  // If already bound — check match
  if (user.hwid) {
    if (user.hwid === hwid) return res.json({ success: true, message: 'HWID совпадает' });
    return res.status(403).json({ error: 'HWID не совпадает. Купите ключ сброса (150₽) для смены устройства.' });
  }

  // First bind
  const db = getDB();
  db.run("UPDATE users SET hwid=? WHERE id=?", [hwid, req.userId]);
  save();
  res.json({ success: true, message: 'HWID привязан к аккаунту' });
});

router.post('/change-password', auth, (req, res) => {
  const { password } = req.body;
  if (!password || password.length < 6) return res.status(400).json({ error: 'Минимум 6 символов' });
  const db = getDB();
  db.run("UPDATE users SET password=? WHERE id=?", [bcrypt.hashSync(password, 10), req.userId]);
  save();
  res.json({ success: true });
});

module.exports = router;
