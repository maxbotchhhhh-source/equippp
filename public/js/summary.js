(function () {
  'use strict';
  var A = App, esc = A.esc;
  A.mount('summary', 'Всё оборудование', 'Что и в каких кабинетах находится, сколько и с какого момента').then(function (view) {
    if (!view) return;
    var all = [], tab = 'types', q = '', cat = '', roomF = '';

    A.api('/api/items').then(function (r) { all = r.items; render(); }).catch(function (e) { view.innerHTML = '<div class="panel"><div class="empty"><b>Ошибка загрузки</b>' + esc(e.message) + '</div></div>'; });

    function render() {
      var rooms = {}; all.forEach(function (x) { rooms[x.roomId] = { id: x.roomId, number: x.roomNumber, name: x.roomName }; });
      var roomList = Object.keys(rooms).map(function (k) { return rooms[k]; }).sort(function (a, b) { return A.byNumber(a.number, b.number); });
      var rows = all.filter(function (x) {
        return (!q || x.typeName.toLowerCase().indexOf(q.toLowerCase()) > -1) && (!cat || x.category === cat) && (!roomF || String(x.roomId) === roomF);
      });
      var total = rows.reduce(function (s, x) { return s + x.qty; }, 0);
      var h = '<div class="filters"><div class="field grow"><label for="q">Поиск по названию</label><input class="input" id="q" type="search" placeholder="Например: проектор" value="' + esc(q) + '"></div>' +
        '<div class="field"><label for="cat">Категория</label><select class="input" id="cat"><option value="">Все категории</option>' + A.meta().categories.map(function (c) { return '<option' + (c === cat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="room">Кабинет</label><select class="input" id="room"><option value="">Все кабинеты</option>' + roomList.map(function (r) { return '<option value="' + r.id + '"' + (String(r.id) === roomF ? ' selected' : '') + '>' + esc(r.number) + ' — ' + esc(r.name) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="tabs" role="tablist"><button class="tab" role="tab" data-tab="types" aria-selected="' + (tab === 'types') + '">По видам оборудования</button><button class="tab" role="tab" data-tab="all" aria-selected="' + (tab === 'all') + '">Все записи с датами</button></div>';

      if (!rows.length) {
        h += '<div class="panel"><div class="empty">' + A.ICON.empty + '<b>Ничего не найдено</b>Измените поиск или фильтры.</div></div>';
      } else if (tab === 'types') {
        var g = {};
        rows.forEach(function (x) { var o = g[x.typeId] || (g[x.typeId] = { name: x.typeName, category: x.category, sum: 0, by: {} }); o.sum += x.qty; var b = o.by[x.roomId] || (o.by[x.roomId] = { id: x.roomId, number: x.roomNumber, qty: 0 }); b.qty += x.qty; });
        var arr = Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'ru'); });
        h += '<div class="panel"><div class="table-wrap"><table><thead><tr><th>Оборудование</th><th>Категория</th><th class="num">Всего</th><th>Где находится</th></tr></thead><tbody>' +
          arr.map(function (o) {
            return '<tr><td><b>' + esc(o.name) + '</b></td><td><span class="pill">' + esc(o.category) + '</span></td><td class="num"><b>' + o.sum + '</b></td><td><div class="chips">' +
              Object.keys(o.by).map(function (k) { var b = o.by[k]; return '<a class="chip" href="room.html?id=' + b.id + '">каб. ' + esc(b.number) + ' <b>× ' + b.qty + '</b></a>'; }).join('') + '</div></td></tr>';
          }).join('') + '</tbody></table></div></div>';
      } else {
        var sorted = rows.slice().sort(function (a, b) { return a.typeName.localeCompare(b.typeName, 'ru') || A.byNumber(a.roomNumber, b.roomNumber); });
        h += '<div class="panel"><div class="table-wrap"><table><thead><tr><th>Оборудование</th><th>Кабинет</th><th class="num">Кол-во</th><th>В кабинете с</th></tr></thead><tbody>' +
          sorted.map(function (x) { return '<tr><td><b>' + esc(x.typeName) + '</b></td><td><a href="room.html?id=' + x.roomId + '">' + esc(x.roomNumber) + ' — ' + esc(x.roomName) + '</a></td><td class="num"><b>' + x.qty + '</b> шт.</td><td>' + A.fmtDate(x.since) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
      }
      h += '<p class="hint" style="margin-top:12px">Показано единиц: <b>' + total + '</b></p>';
      view.innerHTML = h;
      var qi = document.getElementById('q');
      qi.addEventListener('input', function () { q = qi.value; var p = qi.selectionStart; render(); var n = document.getElementById('q'); n.focus(); n.setSelectionRange(p, p); });
      document.getElementById('cat').addEventListener('change', function (e) { cat = e.target.value; render(); });
      document.getElementById('room').addEventListener('change', function (e) { roomF = e.target.value; render(); });
      view.querySelectorAll('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { tab = b.getAttribute('data-tab'); render(); }); });
    }
  });
})();
