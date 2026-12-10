-- Учёт оборудования в кабинетах. PostgreSQL 15+, 3НФ.
-- Мягкое удаление: is_deleted + deleted_by. Физическое удаление записей запрещено.

BEGIN;

CREATE TABLE roles (
    id          SMALLSERIAL PRIMARY KEY,
    code        VARCHAR(20)  NOT NULL UNIQUE,
    name        VARCHAR(50)  NOT NULL,
    description TEXT
);

CREATE TABLE users (
    id            SERIAL PRIMARY KEY,
    role_id       SMALLINT     NOT NULL REFERENCES roles(id),
    login         VARCHAR(50)  NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name     VARCHAR(150) NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    is_deleted    BOOLEAN      NOT NULL DEFAULT FALSE,
    deleted_by    INTEGER REFERENCES users(id)
);

-- Кабинеты и помещения
CREATE TABLE rooms (
    id         SERIAL PRIMARY KEY,
    number     VARCHAR(10)  NOT NULL,
    name       VARCHAR(60)  NOT NULL,
    floor      SMALLINT     NOT NULL CHECK (floor BETWEEN 1 AND 9),
    kind       VARCHAR(30)  NOT NULL,
    owner      VARCHAR(60)  NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    is_deleted BOOLEAN      NOT NULL DEFAULT FALSE,
    deleted_by INTEGER REFERENCES users(id)
);
-- номер уникален среди неудалённых кабинетов
CREATE UNIQUE INDEX rooms_number_uq ON rooms (lower(number)) WHERE NOT is_deleted;

-- Справочник видов оборудования
CREATE TABLE equipment_types (
    id       SERIAL PRIMARY KEY,
    name     VARCHAR(50) NOT NULL,
    category VARCHAR(30) NOT NULL
);
CREATE UNIQUE INDEX equipment_types_name_uq ON equipment_types (lower(name));

-- Оборудование в кабинетах: сколько и с какой даты
CREATE TABLE room_equipment (
    id         SERIAL PRIMARY KEY,
    room_id    INTEGER     NOT NULL REFERENCES rooms(id),
    type_id    INTEGER     NOT NULL REFERENCES equipment_types(id),
    qty        INTEGER     NOT NULL CHECK (qty BETWEEN 1 AND 999),
    since      DATE        NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    is_deleted BOOLEAN     NOT NULL DEFAULT FALSE,
    deleted_by INTEGER REFERENCES users(id)
);
CREATE INDEX room_equipment_room_idx ON room_equipment (room_id) WHERE NOT is_deleted;

-- Журнал действий
CREATE TABLE audit_log (
    id         BIGSERIAL PRIMARY KEY,
    user_id    INTEGER REFERENCES users(id),
    action     VARCHAR(20)  NOT NULL,      -- create | update | delete | login | logout
    table_name VARCHAR(50)  NOT NULL,
    record_id  INTEGER,
    field_name VARCHAR(50),
    old_value  TEXT,
    new_value  TEXT,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);

-- Защита формы входа от подбора пароля
CREATE TABLE login_attempts (
    id         BIGSERIAL PRIMARY KEY,
    ip_address VARCHAR(45) NOT NULL,
    login      VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_idx ON login_attempts (ip_address, created_at);

-- Запрет физического удаления
CREATE FUNCTION forbid_hard_delete() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'Физическое удаление из таблицы % запрещено, используйте is_deleted', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_no_delete          BEFORE DELETE ON users          FOR EACH ROW EXECUTE FUNCTION forbid_hard_delete();
CREATE TRIGGER rooms_no_delete          BEFORE DELETE ON rooms          FOR EACH ROW EXECUTE FUNCTION forbid_hard_delete();
CREATE TRIGGER room_equipment_no_delete BEFORE DELETE ON room_equipment FOR EACH ROW EXECUTE FUNCTION forbid_hard_delete();
CREATE TRIGGER audit_no_delete          BEFORE DELETE ON audit_log      FOR EACH ROW EXECUTE FUNCTION forbid_hard_delete();

COMMIT;
