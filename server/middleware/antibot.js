// ===== ANTI-BOT / RATE LIMITER =====
const rateLimit = {};
const WINDOW = 60000; // 1 minute
const MAX_REQUESTS = 30; // per window per IP
const BLOCK_DURATION = 300000; // 5 min block
const blocked = {};

function getIP(req) {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
}

function rateLimiter(req, res, next) {
  const ip = getIP(req);
  const now = Date.now();

  // Check if blocked
  if (blocked[ip] && blocked[ip] > now) {
    return res.status(429).json({ error: 'Слишком много запросов. Подождите 5 минут.' });
  }

  // Init or clean
  if (!rateLimit[ip] || rateLimit[ip].reset < now) {
    rateLimit[ip] = { count: 0, reset: now + WINDOW };
  }

  rateLimit[ip].count++;

  if (rateLimit[ip].count > MAX_REQUESTS) {
    blocked[ip] = now + BLOCK_DURATION;
    return res.status(429).json({ error: 'Слишком много запросов. Заблокировано на 5 минут.' });
  }

  next();
}

// Auth-specific rate limit (stricter)
const authLimit = {};
const AUTH_MAX = 5; // 5 attempts per minute
const AUTH_BLOCK = 600000; // 10 min

function authRateLimiter(req, res, next) {
  const ip = getIP(req);
  const now = Date.now();

  if (blocked[ip] && blocked[ip] > now) {
    return res.status(429).json({ error: 'Слишком много попыток. Подождите.' });
  }

  if (!authLimit[ip] || authLimit[ip].reset < now) {
    authLimit[ip] = { count: 0, reset: now + WINDOW };
  }

  authLimit[ip].count++;

  if (authLimit[ip].count > AUTH_MAX) {
    blocked[ip] = now + AUTH_BLOCK;
    return res.status(429).json({ error: 'Слишком много попыток входа. Заблокировано на 10 минут.' });
  }

  next();
}

// Cleanup old entries every 5 min
setInterval(() => {
  const now = Date.now();
  for (const ip in rateLimit) { if (rateLimit[ip].reset < now) delete rateLimit[ip]; }
  for (const ip in authLimit) { if (authLimit[ip].reset < now) delete authLimit[ip]; }
  for (const ip in blocked) { if (blocked[ip] < now) delete blocked[ip]; }
}, 300000);

module.exports = { rateLimiter, authRateLimiter };
