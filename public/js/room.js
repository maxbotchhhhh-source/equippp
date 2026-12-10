(function () {
  'use strict';
  var A = App, esc = A.esc;
  var id = Number(new URLSearchParams(location.search).get('id'));
  A.mount('rooms', 'Кабинет', '', '', '<a href="rooms.html">Кабинеты</a>').then(function (view) {
    if (!view) return;
    var room = null, items = [];

    function notFound() {
      document.querySelector('h1').textContent = 'Кабинет не найден';
      view.innerHTML = '<div class="panel"><div class="empty">' + A.ICON.empty + '<b>Такого кабинета нет</b>Возможно, он был удалён. <a href="rooms.html">Вернуться к списку</a></div></div>';
    }
    function load() {
      return A.api('/api/rooms/' + id).then(function (r) { room = r.room; items = r.items; render(); }).catch(function (e) { if (e.status === 404 || e.status === 400) notFound(); else view.innerHTML = '<div class="panel"><div class="empty"><b>Ошибка загрузки</b>' + esc(e.message) + '</div></div>'; });
    }

    function render() {
      document.querySelector('h1').textContent = 'Кабинет ' + room.number;
      document.querySelector('.topbar p') ? (document.querySelector('.topbar p').textContent = room.name) : document.querySelector('.topbar h1').insertAdjacentHTML('afterend', '<p>' + esc(room.name) + '</p>');
      if (!document.getElementById('addEq')) {
        document.querySelector('.top-actions').innerHTML = '<button class="btn btn-primary" id="addEq" type="button">＋ Добавить оборудование</button>';
        document.getElementById('addEq').addEventListener('click', add);
      }
      document.querySelector('.crumbs').innerHTML = '<a href="rooms.html">Кабинеты</a> / ' + esc(room.number);
      document.title = 'Кабинет ' + room.number + ' — Учёт оборудования';
      var units = items.reduce(function (s, p) { return s + p.qty; }, 0), kinds = {}; items.forEach(function (p) { kinds[p.typeId] = 1; });
      var h = '<div class="stats">' +
        '<div class="stat"><span>Тип помещения</span><b style="font-size:20px;padding-top:6px">' + esc(room.kind) + '</b></div>' +
        '<div class="stat"><span>Этаж · ответственный</span><b style="font-size:20px;padding-top:6px">' + room.floor + ' · ' + esc(room.owner || '—') + '</b></div>' +
        '<div class="stat"><span>Всего единиц</span><b>' + units + '</b></div>' +
        '<div class="stat"><span>Видов оборудования</span><b>' + Object.keys(kinds).length + '</b></div></div>';
      h += '<div class="panel"><div class="panel-head"><h2>Оборудование в кабинете</h2><span class="hint">Записей: ' + items.length + '</span></div>';
      if (!items.length) {
        h += '<div class="empty">' + A.ICON.empty + '<b>В кабинете пока нет оборудования</b>Нажмите «Добавить оборудование».</div>';
      } else {
        h += '<div class="table-wrap"><table><thead><tr><th>Оборудование</th><th>Категория</th><th class="num">Кол-во</th><th>В кабинете с</th><th></th></tr></thead><tbody>' +
          items.map(function (p) {
            return '<tr><td><b>' + esc(p.typeName) + '</b></td><td><span class="pill">' + esc(p.category) + '</span></td><td class="num"><b>' + p.qty + '</b> шт.</td><td>' + A.fmtDate(p.since) + '</td>' +
              '<td class="act"><button class="btn btn-sm" type="button" data-edit="' + p.id + '">Изменить</button><button class="btn btn-sm btn-ghost-danger" type="button" data-rm="' + p.id + '">Убрать</button></td></tr>';
          }).join('') + '</tbody></table></div>';
      }
      h += '</div>';
      view.innerHTML = h;
      view.querySelectorAll('[data-edit]').forEach(function (b) { b.addEventListener('click', function () { edit(Number(b.getAttribute('data-edit'))); }); });
      view.querySelectorAll('[data-rm]').forEach(function (b) { b.addEventListener('click', function () { remove(Number(b.getAttribute('data-rm'))); }); });
    }

    function qtyDate(qty, since) {
      return '<div class="row"><div class="field"><label for="qty">Количество *</label><input class="input" id="qty" name="qty" type="number" min="1" max="999" value="' + qty + '"><div class="err" data-err="qty"></div></div>' +
        '<div class="field"><label for="since">В кабинете с *</label><input class="input" id="since" name="since" type="date" max="' + A.today() + '" value="' + since + '"><div class="err" data-err="since"></div></div></div>';
    }
    function checkQD(f) {
      var ok = true, q = Number(f.qty.value), s = f.since.value;
      A.fieldError(f, 'qty', ''); A.fieldError(f, 'since', '');
      if (!s) { A.fieldError(f, 'since', 'Укажите дату'); ok = false; } else if (s > A.today()) { A.fieldError(f, 'since', 'Дата не может быть в будущем'); ok = false; }
      if (!(Number.isInteger(q) && q >= 1 && q <= 999)) { A.fieldError(f, 'qty', 'Целое число от 1 до 999'); ok = false; }
      return ok;
    }

    function add() {
      var m = A.meta();
      var opts = m.types.map(function (t) { return '<option value="' + t.id + '">' + esc(t.name) + ' — ' + esc(t.category) + '</option>'; }).join('');
      A.modal({ title: 'Добавить оборудование', text: 'Кабинет ' + esc(room.number) + ' · ' + esc(room.name), ok: 'Добавить',
        body: '<div class="field"><label for="typeId">Вид оборудования *</label><select class="input" id="typeId" name="typeId">' + opts + '<option value="__new">＋ Другое (создать новый вид)…</option></select></div>' +
          '<div id="newType" hidden style="display:none;gap:12px"><div class="field"><label for="tname">Название нового вида *</label><input class="input" id="tname" name="tname" maxlength="50" placeholder="например, 3D-принтер"><div class="err" data-err="tname"></div></div>' +
          '<div class="field"><label for="tcat">Категория</label><select class="input" id="tcat" name="tcat">' + m.categories.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></div></div>' +
          qtyDate(1, A.today()),
        onOpen: function (f) {
          var box = f.querySelector('#newType');
          f.typeId.addEventListener('change', function () { var n = f.typeId.value === '__new'; box.hidden = !n; box.style.display = n ? 'grid' : 'none'; if (n) f.tname.focus(); });
        },
        onSubmit: function (f) {
          var ok = checkQD(f), isNew = f.typeId.value === '__new';
          A.fieldError(f, 'tname', '');
          if (isNew && !f.tname.value.trim()) { A.fieldError(f, 'tname', 'Укажите название'); ok = false; }
          if (!ok) return false;
          var body = { qty: Number(f.qty.value), since: f.since.value };
          if (isNew) body.newType = { name: f.tname.value.trim(), category: f.tcat.value }; else body.typeId = Number(f.typeId.value);
          return A.api('/api/rooms/' + id + '/items', { method: 'POST', body: body })
            .then(function () { return isNew ? A.reloadMeta() : null; }).then(load).then(function () { A.toast('Оборудование добавлено', 'ok'); });
        } });
    }

    function edit(pid) {
      var p = items.filter(function (x) { return x.id === pid; })[0]; if (!p) return;
      A.modal({ title: 'Изменить запись', text: esc(p.typeName), body: qtyDate(p.qty, p.since), ok: 'Сохранить',
        onSubmit: function (f) {
          if (!checkQD(f)) return false;
          return A.api('/api/items/' + pid, { method: 'PUT', body: { qty: Number(f.qty.value), since: f.since.value } }).then(load).then(function () { A.toast('Запись обновлена', 'ok'); });
        } });
    }

    function remove(pid) {
      var p = items.filter(function (x) { return x.id === pid; })[0]; if (!p) return;
      A.modal({ title: 'Убрать из кабинета', text: '<b>' + esc(p.typeName) + '</b> — сейчас ' + p.qty + ' шт. Укажите, сколько единиц убрать. Если убрать все, запись исчезнет.', ok: 'Убрать', danger: true,
        body: '<div class="field"><label for="count">Сколько убрать *</label><input class="input" id="count" name="count" type="number" min="1" max="' + p.qty + '" value="' + p.qty + '"><div class="err" data-err="count"></div></div>',
        onSubmit: function (f) {
          var n = Number(f.count.value); A.fieldError(f, 'count', '');
          if (!(Number.isInteger(n) && n >= 1 && n <= p.qty)) { A.fieldError(f, 'count', 'Число от 1 до ' + p.qty); return false; }
          return A.api('/api/items/' + pid + '/remove', { method: 'POST', body: { count: n } }).then(load).then(function () { A.toast('Убрано: ' + n + ' шт.'); });
        } });
    }
    load();
  });
})();
