(function () {
  'use strict';
  var A = App;
  var f = document.getElementById('f'), al = document.getElementById('alert');

  A.loadSession().then(function (u) { if (u) location.replace('rooms.html'); }).catch(function () { });

  document.getElementById('eye').addEventListener('click', function () {
    var p = f.pass, show = p.type === 'password'; p.type = show ? 'text' : 'password'; this.textContent = show ? 'Скрыть' : 'Показать';
  });

  f.addEventListener('submit', function (e) {
    e.preventDefault(); al.hidden = true;
    var ok = true;
    A.fieldError(f, 'login', ''); A.fieldError(f, 'pass', '');
    if (!f.pass.value) { A.fieldError(f, 'pass', 'Введите пароль2'); ok = false; }
    if (!f.login.value.trim()) { A.fieldError(f, 'login', 'Введите логин1'); ok = false; }
    if (!ok) return;
    A.api('/api/login', { method: 'POST', body: { login: f.login.value, password: f.pass.value } })
      .then(function (r) { A.setCsrf(r.csrf); location.href = 'rooms.html'; })
      .catch(function (err) { al.textContent = err.message; al.hidden = false; f.pass.select(); });
  });
})();
