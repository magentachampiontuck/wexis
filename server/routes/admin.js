const express = require('express');
const { getDB, save } = require('../database');

const router = express.Router();
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'wexis_admin_2026_superSecret';

function adminAuth(req, res, next) {
  const t = req.query.token || req.headers['x-admin-token'];
  if (t !== ADMIN_TOKEN) return res.status(403).json({ error: 'Доступ запрещён' });
  next();
}

router.get('/stats', adminAuth, (req, res) => {
  const db = getDB();
  const totalUsers = db.exec("SELECT COUNT(*) FROM users")[0]?.values[0][0] || 0;
  const activeUsers = db.exec("SELECT COUNT(*) FROM users WHERE plan IS NOT NULL")[0]?.values[0][0] || 0;
  const totalKeys = db.exec("SELECT COUNT(*) FROM keys")[0]?.values[0][0] || 0;
  const usedKeys = db.exec("SELECT COUNT(*) FROM keys WHERE used_by IS NOT NULL")[0]?.values[0][0] || 0;
  res.json({ totalUsers, activeUsers, totalKeys, usedKeys, unusedKeys: totalKeys - usedKeys });
});

router.get('/users', adminAuth, (req, res) => {
  const db = getDB();
  const r = db.exec("SELECT id,username,email,plan,plan_expires,created_at,last_login FROM users ORDER BY id DESC LIMIT 100");
  const users = r.length ? r[0].values.map(v => { const o={}; r[0].columns.forEach((c,i)=>o[c]=v[i]); return o; }) : [];
  res.json({ users });
});

router.get('/keys', adminAuth, (req, res) => {
  const db = getDB();
  const r = db.exec("SELECT * FROM keys ORDER BY id DESC LIMIT 200");
  const keys = r.length ? r[0].values.map(v => { const o={}; r[0].columns.forEach((c,i)=>o[c]=v[i]); return o; }) : [];
  res.json({ keys });
});

router.post('/generate-keys', adminAuth, (req, res) => {
  const { count, plan } = req.body;
  if (!count || !plan) return res.status(400).json({ error: 'count and plan required' });
  if (!['30', '90', 'lifetime', 'reset'].includes(plan)) return res.status(400).json({ error: 'Invalid plan' });
  const db = getDB();
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const generated = [];
  for (let i = 0; i < Math.min(count, 1000); i++) {
    let code = 'WEXIS-';
    for (let j = 0; j < 8; j++) code += chars[Math.floor(Math.random() * chars.length)];
    try { db.run("INSERT INTO keys (code, plan) VALUES (?, ?)", [code, plan]); generated.push(code); } catch {}
  }
  save();
  res.json({ success: true, count: generated.length, keys: generated });
});

module.exports = router;
module.exports.ADMIN_TOKEN = ADMIN_TOKEN;
