// npm run user:create -- <логин> <пароль> "ФИО"
const bcrypt = require('bcryptjs');
const { pool } = require('./db');

async function main() {
  const [login, password, fullName] = process.argv.slice(2);
  if (!login || !password || !fullName) {
    console.error('Использование: npm run user:create -- <логин> <пароль> "ФИО"');
    process.exit(1);
  }
  await pool.query(
    "INSERT INTO users (role_id, login, password_hash, full_name) VALUES ((SELECT id FROM roles WHERE code = 'teacher'), $1, $2, $3)",
    [login, await bcrypt.hash(password, 10), fullName]);
  console.log('Пользователь ' + login + ' создан.');
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
