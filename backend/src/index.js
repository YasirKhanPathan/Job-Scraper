require('dotenv').config();
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const { closeBrowser } = require('./scraper/browser');

const searchRoutes = require('./routes/search');
const jobRoutes = require('./routes/jobs');
const companyRoutes = require('./routes/company');
const exportRoutes = require('./routes/export');

const app = express();
const PORT = process.env.PORT || 4002;

// Allow both local dev and production
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://localhost:4002',
  'https://job-scraper.22.jugaar.ai',
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(null, true); // Allow all in dev
      }
    },
  })
);
app.use(compression());
app.use(express.json());

// Simple in-memory rate limiter
const rateLimiter = new Map();
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX = 20; // 20 requests per minute

app.use('/api/search', (req, res, next) => {
  const ip = req.ip || req.connection.remoteAddress;
  const now = Date.now();
  const record = rateLimiter.get(ip) || { count: 0, resetAt: now + RATE_LIMIT_WINDOW };

  if (now > record.resetAt) {
    record.count = 0;
    record.resetAt = now + RATE_LIMIT_WINDOW;
  }

  record.count++;
  rateLimiter.set(ip, record);

  if (record.count > RATE_LIMIT_MAX) {
    return res.status(429).json({
      error: 'Too many requests. Please wait a minute before trying again.',
      retryAfter: Math.ceil((record.resetAt - now) / 1000),
    });
  }

  next();
});

// Clean up stale rate limit entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [ip, record] of rateLimiter.entries()) {
    if (now > record.resetAt) rateLimiter.delete(ip);
  }
}, 60 * 1000);

app.get('/api/health', (_, res) => res.json({ status: 'ok' }));
app.use('/api/search', searchRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/company', companyRoutes);
app.use('/api/export', exportRoutes);

const server = app.listen(PORT, () => {
  console.log(`Job Scraper backend running on port ${PORT}`);
});

const shutdown = async () => {
  console.log('\nShutting down...');
  server.close();
  await closeBrowser();
  try {
    const { closeBrowser: closeIndeed } = require('./scraper/indeed');
    await closeIndeed();
  } catch (e) {}
  try {
    const { closeBrowser: closeDice } = require('./scraper/dice');
    await closeDice();
  } catch (e) {}
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
