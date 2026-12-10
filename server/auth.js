const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const config = require('./config');
const { audit, exec, q1 } = require('./db');

// права ролей
const PERMISSIONS = { teacher: ['equipment.view', 'equipment.edit'] };

const DUMMY_HASH = bcrypt.hashSync('dummy-password', 10);
const newToken = () => crypto.randomBytes(32).toString('hex');
function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
const clientIp = (req) => String(req.ip || '').replace(/^::ffff:/, '').slice(0, 45);

function csrfToken(req) {
  if (!req.session.csrf) req.session.csrf = newToken();
  return req.session.csrf;
}

/** Все изменяющие запросы должны присылать токен в заголовке X-CSRF-Token. */
function requireCsrf(req, res, next) {
  const token = String(req.get('x-csrf-token') || '');
  const own = String((req.session && req.session.csrf) || '');
  if (!token || !own || !safeEqual(token, own)) {
    return res.status(419).json({ ok: false, error: 'Сессия устарела. Обновите страницу и повторите действие.' });
  }
  next();
}

async function loadUser(req, _res, next) {
  try {
    req.user = null;
    const uid = req.session && req.session.uid;
    if (uid) {
      const u = await q1(
        `SELECT u.id, u.login, u.full_name, r.code AS role, r.name AS role_name
           FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1 AND NOT u.is_deleted`, [uid]);
      if (u) req.user = { id: u.id, login: u.login, fullName: u.full_name, role: u.role, roleName: u.role_name, permissions: PERMISSIONS[u.role] || [] };
      else delete req.session.uid;
    }
    next();
  } catch (e) { next(e); }
}

function requirePerm(perm) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ ok: false, error: 'Требуется вход в систему.' });
    if (!req.user.permissions.includes(perm)) return res.status(403).json({ ok: false, error: 'У вашей роли нет доступа к этому разделу.' });
    next();
  };
}

/** Возвращает null при успехе или текст ошибки. */
async function attemptLogin(req, login, password) {
  const ip = clientIp(req);
  const fails = await q1("SELECT count(*) AS n FROM login_attempts WHERE ip_address = $1 AND created_at > now() - interval '15 minutes'", [ip]);
  if (Number((fails && fails.n) || 0) >= config.loginMaxFail) return 'Слишком много попыток входа. Повторите через 15 минут.';
  const u = await q1('SELECT id, password_hash FROM users WHERE login = $1 AND NOT is_deleted', [login]);
  // хеш сравниваем всегда, чтобы по времени ответа нельзя было узнать, есть ли такой логин
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
  if (!ok || !u) {
    await exec('INSERT INTO login_attempts (ip_address, login) VALUES ($1, $2)', [ip, login.slice(0, 50)]);
    return 'Неверный логин или пароль.';
  }
  req.session = { uid: u.id, csrf: newToken() }; // новая сессия после входа
  await exec('DELETE FROM login_attempts WHERE ip_address = $1', [ip]);
  await audit(u.id, 'login', 'users', u.id);
  return null;
}

module.exports = { csrfToken, requireCsrf, loadUser, requirePerm, attemptLogin };
