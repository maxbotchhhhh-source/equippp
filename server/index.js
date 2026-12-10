const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieSession = require('cookie-session');
const config = require('./config');
const { loadUser } = require('./auth');
const api = require('./api');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet({ crossOriginEmbedderPolicy: false })); // заголовки безопасности, в том числе CSP
app.use(express.json({ limit: '50kb' }));
app.use(cookieSession({
  name: 'sid',
  keys: [config.sessionSecret],
  httpOnly: true,
  sameSite: 'lax',
  maxAge: 8 * 60 * 60 * 1000,
}));

app.use('/api', loadUser, api);
app.use('/api', (_req, res) => res.status(404).json({ ok: false, error: 'Не найдено' }));

// сайт: статические файлы из папки public
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: config.isProd ? '7d' : 0 }));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ ok: false, error: config.isProd ? 'Внутренняя ошибка сервера' : err.message });
});

app.listen(config.port, () => console.log('Сервер запущен: http://localhost:' + config.port));
