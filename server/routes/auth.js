const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDB, save } = require('../database');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'wexis_secret_2026_xK9mP2vL';

router.post('/register', (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) return res.status(400).json({ error: 'Все поля обязательны' });
  if (username.length < 3) return res.status(400).json({ error: 'Имя минимум 3 символа' });
  if (password.length < 6) return res.status(400).json({ error: 'Пароль минимум 6 символов' });
  if (!email.includes('@')) return res.status(400).json({ error: 'Некорректный email' });

  const db = getDB();
  const existing = db.exec("SELECT id FROM users WHERE username = '" + username.replace(/'/g,"''") + "' OR email = '" + email.replace(/'/g,"''") + "'");
  if (existing.length > 0 && existing[0].values.length > 0) {
    return res.status(400).json({ error: 'Имя или email заняты' });
  }

  const hash = bcrypt.hashSync(password, 10);

  db.run("INSERT INTO users (username, email, password, hwid) VALUES (?, ?, ?, ?)", [username, email, hash, null]);
  save();

  const row = db.exec("SELECT id FROM users WHERE username = '" + username.replace(/'/g,"''") + "'");
  const id = row[0].values[0][0];
  const token = jwt.sign({ id, username }, JWT_SECRET, { expiresIn: '30d' });

  res.json({ token, user: { id, username, email, hwid: null, plan: null, plan_expires: null, hwid_resets: 0 } });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Введите логин и пароль' });

  const db = getDB();
  const result = db.exec("SELECT * FROM users WHERE username = '" + username.replace(/'/g,"''") + "'");
  if (!result.length || !result[0].values.length) return res.status(401).json({ error: 'Неверный логин или пароль' });

  const cols = result[0].columns;
  const vals = result[0].values[0];
  const user = {};
  cols.forEach((c, i) => user[c] = vals[i]);

  if (!bcrypt.compareSync(password, user.password)) return res.status(401).json({ error: 'Неверный логин или пароль' });

  db.run("UPDATE users SET last_login = datetime('now') WHERE id = ?", [user.id]);
  save();

  const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id: user.id, username: user.username, email: user.email, hwid: user.hwid, plan: user.plan, plan_expires: user.plan_expires, hwid_resets: user.hwid_resets, created_at: user.created_at } });
});

function rHex(n) { const c='0123456789ABCDEF'; let r=''; for(let i=0;i<n;i++) r+=c[Math.floor(Math.random()*16)]; return r; }

module.exports = router;
module.exports.JWT_SECRET = JWT_SECRET;
