require('dotenv').config();

const isProd = process.env.NODE_ENV === 'production';
const sessionSecret = process.env.SESSION_SECRET || 'dev-secret-change-me';
if (isProd && (sessionSecret === 'dev-secret-change-me' || sessionSecret === 'change-me')) {
  throw new Error('Задайте SESSION_SECRET в файле .env');
}

module.exports = {
  port: Number(process.env.PORT || 3000),
  isProd,
  sessionSecret,
  databaseUrl: process.env.DATABASE_URL || 'postgres://equip:equip_pass@localhost:5432/equipment',
  loginMaxFail: 5, // неудачных входов за 15 минут
};
