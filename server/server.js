const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDB } = require('./database');
const { startBot } = require('./bot');
const { rateLimiter, authRateLimiter } = require('./middleware/antibot');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(rateLimiter); // Global rate limit
app.use(express.static(path.join(__dirname, '..')));

async function start() {
  await initDB();

  const authRoutes = require('./routes/auth');
  const userRoutes = require('./routes/user');

  // Auth routes get stricter rate limiting
  app.use('/api/auth', authRateLimiter, authRoutes);
  app.use('/api/user', userRoutes);

  app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'main.html')));

  app.listen(PORT, () => {
    console.log(`\n  🎮 Wexis Server: http://localhost:${PORT}`);
    console.log(`  Run "node keys.js" to generate activation keys\n`);
  });

  // Start Telegram admin bot
  startBot();
}

start().catch(console.error);
