УЧЁТ ОБОРУДОВАНИЯ В КАБИНЕТАХ (роль: преподаватель)
Стек: HTML + CSS + JavaScript (клиент), Node.js + Express (сервер), PostgreSQL (БД)

1. Установите Node.js 18+ и PostgreSQL 14+.
2. Создайте пользователя и базу (в psql под postgres):
     CREATE USER equip WITH PASSWORD 'equip_pass';
     CREATE DATABASE equipment OWNER equip;
3. В папке проекта:
     copy .env.example .env        (Linux/Mac: cp .env.example .env)
     npm install
     npm run db:install            (создаст таблицы и тестовые данные)
     npm start
4. Откройте http://localhost:3000
   Логин: student   Пароль: Student-1

Другой преподаватель:  npm run user:create
Режим разработки (автоперезапуск):  npm run dev

Структура:
  server/    - сервер (index, api, auth, db, config)
  database/  - schema.sql (таблицы), seed.sql (данные)
  public/    - клиент (html, css, js, fonts)
