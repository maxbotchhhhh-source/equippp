(function () {
  'use strict';
  var A = App, esc = A.esc;
  A.mount('rooms', 'Кабинеты', 'Выберите кабинет, чтобы увидеть оборудование', '<button class="btn btn-primary" id="addRoom" type="button">＋ Добавить кабинет</button>').then(function (view) {
    if (!view) return;
    var rooms = [], q = '', kind = '', types = A.meta().types;

    function load() {
      return A.api('/api/rooms').then(function (r) { rooms = r.rooms; render(); }).catch(function (e) { view.innerHTML = '<div class="panel"><div class="empty"><b>Ошибка загрузки</b>' + esc(e.message) + '</div></div>'; });
    }

    function render() {
      var units = rooms.reduce(function (s, r) { return s + r.units; }, 0);
      var empty = rooms.filter(function (r) { return !r.records; }).length;
      var maxKinds = rooms.reduce(function (m, r) { return Math.max(m, r.kinds); }, 0);
      var list = rooms.filter(function (r) {
        var s = (r.number + ' ' + r.name + ' ' + r.owner).toLowerCase();
        return (!q || s.indexOf(q.toLowerCase()) > -1) && (!kind || r.kind === kind);
      }).sort(function (a, b) { return A.byNumber(a.number, b.number); });

      var h = '<div class="stats">' +
        '<div class="stat"><span>Кабинетов и помещений</span><b>' + rooms.length + '</b></div>' +
        '<div class="stat"><span>Видов в справочнике</span><b>' + types.length + '</b></div>' +
        '<div class="stat"><span>Всего единиц</span><b>' + units + '</b></div>' +
        '<div class="stat"><span>Без оборудования</span><b>' + empty + '</b></div></div>' +
        '<div class="filters"><div class="field grow"><label for="q">Поиск</label><input class="input" id="q" type="search" placeholder="Номер, название или ответственный" value="' + esc(q) + '"></div>' +
        '<div class="field"><label for="kind">Тип помещения</label><select class="input" id="kind"><option value="">Все типы</option>' +
        A.meta().kinds.map(function (k) { return '<option' + (k === kind ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('') + '</select></div></div>';

      if (!list.length) {
        h += '<div class="panel"><div class="empty">' + A.ICON.empty + '<b>' + (rooms.length ? 'Ничего не найдено' : 'Кабинетов пока нет') + '</b>' + (rooms.length ? 'Измените поиск или фильтр.' : 'Нажмите «Добавить кабинет», чтобы создать первый.') + '</div></div>';
      } else {
        h += '<div class="grid">' + list.map(function (r) {
          return '<article class="room"><div class="room-head"><div class="room-num">' + esc(r.number) + '</div><div style="min-width:0"><h3>' + esc(r.name) + '</h3>' +
            '<div class="meta">' + r.floor + ' этаж · ' + esc(r.owner || 'ответственный не указан') + '</div><span class="tag">' + esc(r.kind) + '</span></div></div>' +
            '<div class="room-body"><div><b>' + r.units + '</b>' + A.plural(r.units, 'единица', 'единицы', 'единиц') + '</div><div><b>' + r.kinds + '</b>' + A.plural(r.kinds, 'вид', 'вида', 'видов') + '</div></div>' +
            '<div class="room-foot"><a class="btn btn-primary" href="room.html?id=' + r.id + '">Открыть</a>' +
            '<button class="btn btn-ghost-danger" type="button" data-del="' + r.id + '" aria-label="Удалить кабинет ' + esc(r.number) + '">Удалить</button></div></article>';
        }).join('') + '</div>';
      }
      view.innerHTML = h;
      var qi = document.getElementById('q');
      qi.addEventListener('input', function () { q = qi.value; var pos = qi.selectionStart; render(); var n = document.getElementById('q'); n.focus(); n.setSelectionRange(pos, pos); });
      document.getElementById('kind').addEventListener('change', function (e) { kind = e.target.value; render(); });
      view.querySelectorAll('[data-del]').forEach(function (b) { b.addEventListener('click', function () { delRoom(Number(b.getAttribute('data-del'))); }); });
    }

    document.getElementById('addRoom').addEventListener('click', function () {
      A.modal({ title: 'Новый кабинет', text: 'Заполните данные помещения. Оборудование можно добавить после создания.', ok: 'Создать кабинет',
        body: '<div class="row"><div class="field"><label for="number">Номер *</label><input class="input" id="number" name="number" maxlength="10" placeholder="например, 207"><div class="err" data-err="number"></div></div>' +
          '<div class="field"><label for="floor">Этаж</label><input class="input" id="floor" name="floor" type="number" min="1" max="9" value="1"><div class="err" data-err="floor"></div></div></div>' +
          '<div class="field"><label for="name">Название *</label><input class="input" id="name" name="name" maxlength="60" placeholder="например, Кабинет физики"><div class="err" data-err="name"></div></div>' +
          '<div class="field"><label for="kindSel">Тип помещения</label><select class="input" id="kindSel" name="kind">' + A.meta().kinds.map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label for="owner">Ответственный</label><input class="input" id="owner" name="owner" maxlength="60" value="' + esc(A.Auth.user().fullName) + '"><div class="err" data-err="owner"></div></div>',
        onSubmit: function (f) {
          var n = f.number.value.trim(), nm = f.name.value.trim(), fl = parseInt(f.floor.value, 10), ok = true;
          ['number', 'name', 'floor'].forEach(function (x) { A.fieldError(f, x, ''); });
          if (!(fl >= 1 && fl <= 9)) { A.fieldError(f, 'floor', 'Этаж от 1 до 9'); ok = false; }
          if (!nm) { A.fieldError(f, 'name', 'Укажите название'); ok = false; }
          if (!n) { A.fieldError(f, 'number', 'Укажите номер'); ok = false; }
          if (!ok) return false;
          return A.api('/api/rooms', { method: 'POST', body: { number: n, name: nm, floor: fl, kind: f.kind.value, owner: f.owner.value.trim() } })
            .then(load).then(function () { A.toast('Кабинет ' + n + ' добавлен', 'ok'); });
        } });
    });

    function delRoom(id) {
      var r = rooms.filter(function (x) { return x.id === id; })[0]; if (!r) return;
      A.modal({ title: 'Удалить кабинет ' + r.number + '?',
        text: r.records ? 'В кабинете числится <b>' + r.units + ' ' + A.plural(r.units, 'единица', 'единицы', 'единиц') + '</b> оборудования. Они будут удалены вместе с кабинетом. Действие нельзя отменить.' : 'Кабинет пуст. Действие нельзя отменить.',
        ok: 'Удалить', danger: true,
        onSubmit: function () { return A.api('/api/rooms/' + id, { method: 'DELETE' }).then(load).then(function () { A.toast('Кабинет ' + r.number + ' удалён'); }); } });
    }
    load();
  });
})();
