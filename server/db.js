const { Pool } = require('pg');
const config = require('./config');

const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
pool.on('connect', (c) => { c.query("SET TIME ZONE 'Europe/Samara'").catch(() => {}); });

// Все запросы параметризованные ($1, $2…): значения не попадают в текст SQL.
async function q(sql, params = [], db = pool) { return (await db.query(sql, params)).rows; }
async function q1(sql, params = [], db = pool) { return (await q(sql, params, db))[0] || null; }
async function exec(sql, params = [], db = pool) { return (await db.query(sql, params)).rowCount || 0; }

async function withTx(fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

/** Запись в журнал действий: по строке на каждое изменённое поле. */
async function audit(uid, action, table, recordId, oldV = {}, newV = {}, db = pool) {
  const sql = 'INSERT INTO audit_log (user_id, action, table_name, record_id, field_name, old_value, new_value) VALUES ($1,$2,$3,$4,$5,$6,$7)';
  const s = (v) => (v === null || v === undefined ? null : String(v));
  const fields = Array.from(new Set([...Object.keys(oldV), ...Object.keys(newV)]));
  let logged = false;
  for (const f of fields) {
    const o = s(oldV[f]); const n = s(newV[f]);
    if (action === 'update' && (o || '') === (n || '')) continue;
    await db.query(sql, [uid, action, table, recordId, f, o, n]);
    logged = true;
  }
  if (!logged) await db.query(sql, [uid, action, table, recordId, null, null, null]);
}

module.exports = { pool, q, q1, exec, withTx, audit };
