// Установка БД: npm run db:install [-- логин пароль]
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool, q1 } = require('./db');

async function main() {
  const login = process.argv[2] || 'student';
  const password = process.argv[3] || 'Student-1';
  const exists = await q1("SELECT to_regclass('public.users') AS t");
  if (exists && exists.t) {
    console.error('Таблицы уже существуют. Новый пользователь: npm run user:create -- <логин> <пароль> "ФИО"');
    process.exit(1);
  }
  const dir = path.join(__dirname, '..', 'database');
  await pool.query(fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8'));
  await pool.query(fs.readFileSync(path.join(dir, 'seed.sql'), 'utf8'));
  await pool.query(
    "INSERT INTO users (role_id, login, password_hash, full_name) VALUES ((SELECT id FROM roles WHERE code = 'teacher'), $1, $2, $3)",
    [login, await bcrypt.hash(password, 10), 'Иванова Мария Сергеевна']);
  console.log('База данных создана.\nПреподаватель: логин «' + login + '», пароль «' + password + '»');
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
