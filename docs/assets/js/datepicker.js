/* ปฏิทินเลือกวันที่แบบ วัน เดือน ปี พ.ศ.
 * ใช้ครอบ <select> ที่มี value เป็น yyyy-mm-dd: เลือกได้เฉพาะวันที่อยู่ในตัวเลือกของ select
 * เมื่อเลือกวันจะตั้งค่า select แล้วยิง event change; ถ้าโค้ดตั้งค่า select เองให้เรียก HCDatePicker.refresh() */
(function () {
  'use strict';
  var MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  var DOW = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  var list = [];

  function full(iso) { return Number(iso.slice(8, 10)) + ' ' + MONTHS[Number(iso.slice(5, 7)) - 1] + ' ' + (Number(iso.slice(0, 4)) + 543); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (tag === 'button') e.type = 'button';
    return e;
  }

  function attach(id) {
    var select = document.getElementById(id);
    if (!select) return;
    var name = select.getAttribute('aria-label') || 'วันที่';
    var wrap = el('div', 'dp'), btn = el('button', 'dp-btn'), pop = el('div', 'dp-pop');
    var text = el('span', 'dp-text'), icon = el('i', 'fa-solid fa-calendar-days');
    var month = '';
    btn.id = id + 'Btn';
    btn.appendChild(text);
    btn.appendChild(icon);
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    pop.id = id + 'Pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'ปฏิทิน' + name);
    pop.hidden = true;
    select.hidden = true;
    select.parentNode.insertBefore(wrap, select.nextSibling);
    wrap.appendChild(btn);
    wrap.appendChild(pop);

    function values() { return Array.prototype.map.call(select.options, function (o) { return o.value; }); }
    function refresh() {
      text.textContent = select.value ? full(select.value) : '–';
      btn.setAttribute('aria-label', name + ' ' + text.textContent);
      btn.disabled = !select.options.length;
    }
    function close(focus) {
      if (pop.hidden) return;
      pop.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (focus) btn.focus();
    }
    function draw(focusDay) {
      var all = values(), first = all[0].slice(0, 7), last = all[all.length - 1].slice(0, 7);
      var y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
      var days = new Date(Date.UTC(y, m, 0)).getUTCDate(), lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
      pop.textContent = '';
      var head = el('div', 'dp-head'), prev = el('button', 'dp-nav', '‹'), next = el('button', 'dp-nav', '›');
      prev.setAttribute('aria-label', 'เดือนก่อนหน้า');
      next.setAttribute('aria-label', 'เดือนถัดไป');
      prev.disabled = month <= first;
      next.disabled = month >= last;
      var move = function (step) {
        var d = new Date(Date.UTC(y, m - 1 + step, 1));
        month = d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1);
        draw();
      };
      prev.addEventListener('click', function (ev) { ev.stopPropagation(); move(-1); });
      next.addEventListener('click', function (ev) { ev.stopPropagation(); move(1); });
      head.appendChild(prev);
      head.appendChild(el('b', 'dp-title', MONTHS[m - 1] + ' ' + (y + 543)));
      head.appendChild(next);
      pop.appendChild(head);
      var grid = el('div', 'dp-grid');
      DOW.forEach(function (d) { grid.appendChild(el('span', 'dp-dow', d)); });
      for (var i = 0; i < lead; i++) grid.appendChild(el('span'));
      for (var n = 1; n <= days; n++) {
        (function (iso, n) {
          var b = el('button', 'dp-day' + (iso === select.value ? ' on' : ''), String(n));
          b.dataset.date = iso;
          b.disabled = all.indexOf(iso) < 0;
          b.setAttribute('aria-label', full(iso));
          b.setAttribute('aria-pressed', String(iso === select.value));
          b.addEventListener('click', function (ev) {
            ev.stopPropagation();
            select.value = iso;
            refresh();
            close(true);
            select.dispatchEvent(new Event('change', { bubbles: true }));
          });
          grid.appendChild(b);
        })(month + '-' + pad(n), n);
      }
      pop.appendChild(grid);
      var target = pop.querySelector('[data-date="' + (focusDay || select.value) + '"]:not([disabled])') || pop.querySelector('.dp-day:not([disabled])');
      if (target) target.focus();
    }
    function open() {
      if (!select.options.length) return;
      list.forEach(function (p) { p.close(); });
      month = (select.value || values()[values().length - 1]).slice(0, 7);
      pop.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      draw();
    }

    btn.addEventListener('click', function (ev) { ev.stopPropagation(); if (pop.hidden) open(); else close(); });
    pop.addEventListener('click', function (ev) { ev.stopPropagation(); });
    wrap.addEventListener('keydown', function (ev) {
      if (pop.hidden) return;
      if (ev.key === 'Escape') { close(true); return; }
      var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[ev.key];
      var cur = document.activeElement && document.activeElement.dataset.date;
      if (!step || !cur) return;
      ev.preventDefault();
      var d = new Date(cur + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() + step);
      var iso = d.toISOString().slice(0, 10);
      if (values().indexOf(iso) < 0) return;
      month = iso.slice(0, 7);
      draw(iso);
    });
    list = list.filter(function (p) { return p.wrap.isConnected; }); // ทิ้งปฏิทินของหน้าที่วาดใหม่แล้ว
    list.push({ wrap: wrap, refresh: refresh, close: close });
    refresh();
  }

  document.addEventListener('click', function () { list.forEach(function (p) { p.close(); }); });
  window.HCDatePicker = { attach: attach, refresh: function () { list.forEach(function (p) { p.refresh(); }); } };
})();
