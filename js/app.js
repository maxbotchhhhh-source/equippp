/* Учёт оборудования: общие функции клиента (запросы к серверу, вход, окна, оболочка страницы) */
(function () {
  "use strict";

  /* ---------- вспомогательные ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function today() {
    var d = new Date();
    return (
      d.getFullYear() +
      "-" +
      String(d.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(d.getDate()).padStart(2, "0")
    );
  }
  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? m[3] + "." + m[2] + "." + m[1] : "—";
  }
  function plural(n, a, b, c) {
    n = Math.abs(n) % 100;
    var n1 = n % 10;
    if (n > 10 && n < 20) return c;
    if (n1 > 1 && n1 < 5) return b;
    if (n1 === 1) return a;
    return c;
  }
  function initials(name) {
    return String(name)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(function (w) {
        return w[0];
      })
      .join("")
      .toUpperCase();
  }
  function $(s, r) {
    return (r || document).querySelector(s);
  }
  function byNumber(a, b) {
    return String(a).localeCompare(String(b), "ru", { numeric: true });
  }

  /* ---------- запросы к серверу ---------- */
  var csrf = "";
  var session = { user: null };

  function api(url, opt) {
    opt = opt || {};
    var method = opt.method || "GET";
    var headers = { Accept: "application/json" };
    if (method !== "GET") {
      headers["Content-Type"] = "application/json";
      headers["X-CSRF-Token"] = csrf;
    }
    return fetch("https://rhfuiwrfhiuwh.a.2na.am" + url, {
      method: method,
      credentials: 'include',
      headers: headers,
      credentials: "same-origin",
      body: opt.body === undefined ? undefined : JSON.stringify(opt.body),
    }).then(function (r) {
      return r
        .json()
        .catch(function () {
          return null;
        })
        .then(function (data) {
          if (r.status === 401 && url !== "/api/login") {
            location.href = "index.html";
          }
          if (!r.ok || (data && data.ok === false)) {
            var e = new Error(
              (data && data.error) || "Ошибка связи с сервером (" + r.status + ")",
            );
            e.field = data && data.field;
            e.status = r.status;
            throw e;
          }
          return data;
        });
    });
  }

  /** Загружает сеанс (пользователь и CSRF-токен). */
  function loadSession() {
    return api("/api/session").then(function (s) {
      csrf = s.csrf;
      session.user = s.user;
      return s.user;
    });
  }
  function setCsrf(t) {
    if (t) csrf = t;
  }

  var Auth = {
    user: function () {
      return session.user;
    },
    logout: function () {
      api("/api/logout", { method: "POST", body: {} })
        .catch(function () {})
        .then(function () {
          location.href = "index.html";
        });
    },
  };

  var meta = null;
  function loadMeta() {
    return api("/api/meta").then(function (m) {
      meta = m;
      return m;
    });
  }

  /* ---------- уведомления и окна ---------- */
  function toast(msg, type) {
    var box = $(".toasts");
    if (!box) {
      box = document.createElement("div");
      box.className = "toasts";
      box.setAttribute("role", "status");
      document.body.appendChild(box);
    }
    var t = document.createElement("div");
    t.className = "toast " + (type || "");
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () {
      t.remove();
    }, 3200);
  }

  function fieldError(form, name, msg) {
    var el = form.elements[name];
    if (!el) return;
    el.classList.toggle("invalid", !!msg);
    var e = form.querySelector('[data-err="' + name + '"]');
    if (e) e.textContent = msg || "";
    if (msg) el.focus();
  }

  /** Окно с формой. onSubmit может вернуть false (остаться) или промис; ошибки сервера показываются в окне. */
  function modal(opt) {
    var prev = document.activeElement,
      busy = false;
    var ov = document.createElement("div");
    ov.className = "overlay";
    ov.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt">' +
      '<form novalidate><div class="modal-head"><h2 id="mt">' +
      esc(opt.title) +
      "</h2>" +
      (opt.text ? "<p>" + opt.text + "</p>" : "") +
      "</div>" +
      '<div class="modal-body"><div class="alert" data-alert hidden role="alert"></div>' +
      (opt.body || "") +
      "</div>" +
      '<div class="modal-foot"><button type="button" class="btn" data-x>' +
      esc(opt.cancel || "Отмена") +
      "</button>" +
      '<button type="submit" class="btn ' +
      (opt.danger ? "btn-danger" : "btn-primary") +
      '">' +
      esc(opt.ok || "Сохранить") +
      "</button></div></form></div>";
    document.body.appendChild(ov);
    var form = $("form", ov),
      alertBox = $("[data-alert]", ov),
      okBtn = $("button[type=submit]", ov);
    function close() {
      ov.remove();
      document.removeEventListener("keydown", onKey);
      if (prev && prev.focus) prev.focus();
    }
    function onKey(e) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", onKey);
    ov.addEventListener("mousedown", function (e) {
      if (e.target === ov) close();
    });
    $("[data-x]", ov).addEventListener("click", close);
    form.addEventListener("input", function (e) {
      var n = e.target && e.target.name;
      if (!n) return;
      e.target.classList.remove("invalid");
      var er = form.querySelector('[data-err="' + n + '"]');
      if (er) er.textContent = "";
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (busy) return;
      alertBox.hidden = true;
      busy = true;
      okBtn.disabled = true;
      Promise.resolve()
        .then(function () {
          return opt.onSubmit(form, ov);
        })
        .then(function (r) {
          if (r !== false) close();
        })
        .catch(function (err) {
          if (err && err.field && form.elements[err.field])
            fieldError(form, err.field, err.message);
          else {
            alertBox.textContent = (err && err.message) || "Ошибка";
            alertBox.hidden = false;
          }
        })
        .then(function () {
          busy = false;
          okBtn.disabled = false;
        });
    });
    var first = $("input,select", ov) || okBtn;
    first.focus();
    if (opt.onOpen) opt.onOpen(form, ov);
    return { close: close };
  }

  /* ---------- оболочка страницы ---------- */
  var ICON = {
    rooms:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21V8l9-5 9 5v13"/><path d="M9 21v-6h6v6"/></svg>',
    all: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
    logo: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
    empty:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></svg>',
  };

  /** Рисует оболочку и возвращает промис с областью содержимого (или null, если нет входа). */
  function mount(active, title, sub, actions, crumbs) {
    return loadSession()
      .then(function (u) {
        if (!u) {
          location.replace("index.html");
          return null;
        }
        return loadMeta().then(function () {
          var app = document.getElementById("app");
          app.className = "shell";
          app.innerHTML =
            '<aside class="side" id="side"><div class="brand"><div class="brand-logo">' +
            ICON.logo +
            "</div><div><b>Учёт оборудования</b><small>Гуманитарный колледж</small></div></div>" +
            '<nav class="nav" aria-label="Основное меню"><div class="nav-title">Разделы</div>' +
            '<a href="rooms.html" class="' +
            (active === "rooms" ? "active" : "") +
            '">' +
            ICON.rooms +
            "Кабинеты</a>" +
            '<a href="summary.html" class="' +
            (active === "summary" ? "active" : "") +
            '">' +
            ICON.all +
            "Всё оборудование</a></nav>" +
            '<div class="side-foot"><div class="user"><div class="avatar">' +
            esc(initials(u.fullName)) +
            "</div><div><b>" +
            esc(u.fullName) +
            "</b><small>" +
            esc(u.roleName) +
            "</small></div></div>" +
            '<button class="btn" id="logoutBtn" type="button">Выйти</button></div></aside>' +
            '<div class="scrim" id="scrim"></div>' +
            '<div class="content"><header class="topbar"><div class="top-left"><button class="burger" id="burger" aria-label="Открыть меню" type="button">☰</button><div><h1>' +
            esc(title) +
            "</h1>" +
            (sub ? "<p>" + esc(sub) + "</p>" : "") +
            '</div></div><div class="top-actions">' +
            (actions || "") +
            "</div></header>" +
            '<main id="main">' +
            (crumbs ? '<div class="crumbs">' + crumbs + "</div>" : "") +
            '<div id="view"><div class="empty">Загрузка…</div></div></main></div>';
          document.title = title + " — Учёт оборудования";
          var side = $("#side"),
            scrim = $("#scrim");
          function tog(o) {
            side.classList.toggle("open", o);
            scrim.classList.toggle("show", o);
          }
          $("#burger").addEventListener("click", function () {
            tog(true);
          });
          scrim.addEventListener("click", function () {
            tog(false);
          });
          $("#logoutBtn").addEventListener("click", Auth.logout);
          return $("#view");
        });
      })
      .catch(function (e) {
        document.getElementById("app").innerHTML =
          '<div class="empty"><b>Не удалось загрузить страницу</b>' +
          esc(e.message) +
          "</div>";
        return null;
      });
  }

  window.App = {
    api: api,
    setCsrf: setCsrf,
    loadSession: loadSession,
    Auth: Auth,
    meta: function () {
      return meta;
    },
    reloadMeta: loadMeta,
    esc: esc,
    today: today,
    fmtDate: fmtDate,
    plural: plural,
    byNumber: byNumber,
    toast: toast,
    modal: modal,
    fieldError: fieldError,
    mount: mount,
    ICON: ICON,
    $: $,
  };
})();
