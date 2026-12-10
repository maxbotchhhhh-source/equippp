const express = require('express');
const { attemptLogin, csrfToken, requireCsrf, requirePerm } = require('./auth');
const { audit, exec, q, q1, withTx } = require('./db');

const ROOM_KINDS = ['Учебный кабинет', 'Лаборатория', 'Мастерская', 'Актовый зал', 'Склад', 'Административное'];
const CATEGORIES = ['Компьютерная техника', 'Сетевое оборудование', 'Мультимедиа', 'Оргтехника', 'Мебель', 'Безопасность', 'Прочее'];

const api = express.Router();

/** Ошибка проверки данных: клиент получит код 400 и имя поля. */
class Bad extends Error { constructor(msg, field) { super(msg); this.field = field || null; } }

// обёртка для async-обработчиков (Express 4 сам ошибки промисов не ловит)
const h = (fn) => (req, res, next) => fn(req, res).catch((e) => {
  if (e instanceof Bad) return res.status(400).json({ ok: false, error: e.message, field: e.field });
  next(e);
});

const VIEW = requirePerm('equipment.view');
const EDIT = requirePerm('equipment.edit');

function idParam(req) {
  const n = Number(req.params.id);
  if (!Number.isInteger(n) || n < 1) throw new Bad('Не найдено');
  return n;
}
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Samara' });

function parseQty(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 999) throw new Bad('Целое число от 1 до 999', 'qty');
  return n;
}
function parseSince(v) {
  const s = String(v || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) !== s) throw new Bad('Укажите дату', 'since');
  if (s > today()) throw new Bad('Дата не может быть в будущем', 'since');
  return s;
}

/* ---------- сессия и вход ---------- */
api.get('/session', (req, res) => res.json({ ok: true, csrf: csrfToken(req), user: req.user }));

api.post('/login', requireCsrf, h(async (req, res) => {
  if (req.user) return res.json({ ok: true, csrf: csrfToken(req) });
  const error = await attemptLogin(req, String((req.body && req.body.login) || '').trim(), String((req.body && req.body.password) || ''));
  if (error) return res.status(401).json({ ok: false, error });
  res.json({ ok: true, csrf: csrfToken(req) });
}));

api.post('/logout', requireCsrf, h(async (req, res) => {
  if (req.user) await audit(req.user.id, 'logout', 'users', req.user.id);
  req.session = null;
  res.json({ ok: true });
}));

/* ---------- справочники ---------- */
api.get('/meta', VIEW, h(async (_req, res) => {
  const types = await q('SELECT id, name, category FROM equipment_types ORDER BY category, name');
  res.json({ ok: true, kinds: ROOM_KINDS, categories: CATEGORIES, types });
}));

/* ---------- кабинеты ---------- */
api.get('/rooms', VIEW, h(async (_req, res) => {
  const rooms = await q(
    `SELECT r.id, r.number, r.name, r.floor, r.kind, r.owner,
            COALESCE(SUM(e.qty), 0)::int AS units,
            COUNT(DISTINCT e.type_id)::int AS kinds,
            COUNT(e.id)::int AS records
       FROM rooms r
       LEFT JOIN room_equipment e ON e.room_id = r.id AND NOT e.is_deleted
      WHERE NOT r.is_deleted
      GROUP BY r.id`);
  res.json({ ok: true, rooms });
}));

api.post('/rooms', requireCsrf, EDIT, h(async (req, res) => {
  const b = req.body || {};
  const number = String(b.number || '').trim();
  const name = String(b.name || '').trim();
  const owner = String(b.owner || '').trim();
  const kind = String(b.kind || '');
  const floor = Number(b.floor);
  if (!number || number.length > 10) throw new Bad('Укажите номер (до 10 символов)', 'number');
  if (!name || name.length > 60) throw new Bad('Укажите название (до 60 символов)', 'name');
  if (!Number.isInteger(floor) || floor < 1 || floor > 9) throw new Bad('Этаж от 1 до 9', 'floor');
  if (!ROOM_KINDS.includes(kind)) throw new Bad('Выберите тип помещения', 'kind');
  if (owner.length > 60) throw new Bad('Не более 60 символов', 'owner');
  if (await q1('SELECT 1 FROM rooms WHERE lower(number) = lower($1) AND NOT is_deleted', [number])) throw new Bad('Кабинет с таким номером уже есть', 'number');
  const room = await withTx(async (c) => {
    const r = await q1('INSERT INTO rooms (number, name, floor, kind, owner) VALUES ($1,$2,$3,$4,$5) RETURNING id', [number, name, floor, kind, owner], c);
    await audit(req.user.id, 'create', 'rooms', r.id, {}, { number, name, floor, kind, owner }, c);
    return r;
  });
  res.status(201).json({ ok: true, id: room.id });
}));

api.get('/rooms/:id', VIEW, h(async (req, res) => {
  const id = idParam(req);
  const room = await q1('SELECT id, number, name, floor, kind, owner FROM rooms WHERE id = $1 AND NOT is_deleted', [id]);
  if (!room) return res.status(404).json({ ok: false, error: 'Кабинет не найден' });
  const items = await q(
    `SELECT e.id, e.type_id AS "typeId", t.name AS "typeName", t.category, e.qty, to_char(e.since, 'YYYY-MM-DD') AS since
       FROM room_equipment e JOIN equipment_types t ON t.id = e.type_id
      WHERE e.room_id = $1 AND NOT e.is_deleted
      ORDER BY t.name, e.since`, [id]);
  res.json({ ok: true, room, items });
}));

api.delete('/rooms/:id', requireCsrf, EDIT, h(async (req, res) => {
  const id = idParam(req);
  const uid = req.user.id;
  await withTx(async (c) => {
    const room = await q1('SELECT number FROM rooms WHERE id = $1 AND NOT is_deleted FOR UPDATE', [id], c);
    if (!room) throw new Bad('Кабинет не найден');
    await exec('UPDATE room_equipment SET is_deleted = TRUE, deleted_by = $2, updated_at = now() WHERE room_id = $1 AND NOT is_deleted', [id, uid], c);
    await exec('UPDATE rooms SET is_deleted = TRUE, deleted_by = $2, updated_at = now() WHERE id = $1', [id, uid], c);
    await audit(uid, 'delete', 'rooms', id, { number: room.number }, {}, c);
  });
  res.json({ ok: true });
}));

/* ---------- оборудование в кабинете ---------- */
api.post('/rooms/:id/items', requireCsrf, EDIT, h(async (req, res) => {
  const roomId = idParam(req);
  const b = req.body || {};
  const qty = parseQty(b.qty);
  const since = parseSince(b.since);
  const uid = req.user.id;
  const id = await withTx(async (c) => {
    if (!(await q1('SELECT 1 FROM rooms WHERE id = $1 AND NOT is_deleted', [roomId], c))) throw new Bad('Кабинет не найден');
    let typeId;
    if (b.newType) {
      const name = String(b.newType.name || '').trim();
      const category = String(b.newType.category || '');
      if (!name || name.length > 50) throw new Bad('Укажите название (до 50 символов)', 'tname');
      if (!CATEGORIES.includes(category)) throw new Bad('Выберите категорию', 'tcat');
      if (await q1('SELECT 1 FROM equipment_types WHERE lower(name) = lower($1)', [name], c)) throw new Bad('Такой вид уже есть в списке', 'tname');
      const t = await q1('INSERT INTO equipment_types (name, category) VALUES ($1,$2) RETURNING id', [name, category], c);
      typeId = t.id;
      await audit(uid, 'create', 'equipment_types', typeId, {}, { name, category }, c);
    } else {
      typeId = Number(b.typeId);
      if (!Number.isInteger(typeId) || !(await q1('SELECT 1 FROM equipment_types WHERE id = $1', [typeId], c))) throw new Bad('Выберите вид оборудования', 'typeId');
    }
    const r = await q1('INSERT INTO room_equipment (room_id, type_id, qty, since) VALUES ($1,$2,$3,$4) RETURNING id', [roomId, typeId, qty, since], c);
    await audit(uid, 'create', 'room_equipment', r.id, {}, { room_id: roomId, type_id: typeId, qty, since }, c);
    return r.id;
  });
  res.status(201).json({ ok: true, id });
}));

api.put('/items/:id', requireCsrf, EDIT, h(async (req, res) => {
  const id = idParam(req);
  const qty = parseQty(req.body && req.body.qty);
  const since = parseSince(req.body && req.body.since);
  await withTx(async (c) => {
    const old = await q1("SELECT qty, to_char(since, 'YYYY-MM-DD') AS since FROM room_equipment WHERE id = $1 AND NOT is_deleted FOR UPDATE", [id], c);
    if (!old) throw new Bad('Запись не найдена');
    await exec('UPDATE room_equipment SET qty = $2, since = $3, updated_at = now() WHERE id = $1', [id, qty, since], c);
    await audit(req.user.id, 'update', 'room_equipment', id, old, { qty, since }, c);
  });
  res.json({ ok: true });
}));

/** Убрать часть или всё количество; если убрано всё — запись удаляется (мягко). */
api.post('/items/:id/remove', requireCsrf, EDIT, h(async (req, res) => {
  const id = idParam(req);
  const count = Number(req.body && req.body.count);
  const uid = req.user.id;
  await withTx(async (c) => {
    const old = await q1('SELECT qty FROM room_equipment WHERE id = $1 AND NOT is_deleted FOR UPDATE', [id], c);
    if (!old) throw new Bad('Запись не найдена');
    if (!Number.isInteger(count) || count < 1 || count > old.qty) throw new Bad('Число от 1 до ' + old.qty, 'count');
    if (count === old.qty) {
      await exec('UPDATE room_equipment SET is_deleted = TRUE, deleted_by = $2, updated_at = now() WHERE id = $1', [id, uid], c);
      await audit(uid, 'delete', 'room_equipment', id, { qty: old.qty }, {}, c);
    } else {
      await exec('UPDATE room_equipment SET qty = qty - $2, updated_at = now() WHERE id = $1', [id, count], c);
      await audit(uid, 'update', 'room_equipment', id, { qty: old.qty }, { qty: old.qty - count }, c);
    }
  });
  res.json({ ok: true });
}));

/* ---------- всё оборудование ---------- */
api.get('/items', VIEW, h(async (_req, res) => {
  const items = await q(
    `SELECT e.id, e.room_id AS "roomId", r.number AS "roomNumber", r.name AS "roomName",
            e.type_id AS "typeId", t.name AS "typeName", t.category, e.qty, to_char(e.since, 'YYYY-MM-DD') AS since
       FROM room_equipment e
       JOIN rooms r ON r.id = e.room_id AND NOT r.is_deleted
       JOIN equipment_types t ON t.id = e.type_id
      WHERE NOT e.is_deleted`);
  res.json({ ok: true, items });
}));

module.exports = api;
