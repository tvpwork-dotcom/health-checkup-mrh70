/* ปุ่ม PNG (16:9) ให้ทุกตารางที่มีปุ่ม Excel / CSV / คัดลอก: ไฟล์กลางใช้ร่วมกันได้ทุกเว็บ ต้องมี html2canvas
 *
 * ใส่ <script src="assets/js/table-png.js"></script> แล้วจบ ไม่ต้องแก้โค้ดเดิม
 *   เจอแถบปุ่มที่มี Excel/CSV/คัดลอก จะเพิ่มปุ่ม PNG ต่อท้าย (ยกเว้นแถบของอินโฟกราฟิก ซึ่งมีปุ่มบันทึกรูปอยู่แล้ว)
 *   กราฟ Chart.js ทุกตัว (canvas ในการ์ด) มีปุ่ม PNG เหนือกราฟ วาดใหม่ให้คมตามขนาดรูป; เรียกเองได้: TablePNG.saveChart(canvas, ชื่อไฟล์)
 *   รูปได้ 3840x2160 มีครบทุกแถวทุกคอลัมน์ ตารางยาวแบ่งเป็นหลายคอลัมน์ ยาวกว่า 240 แถวแบ่งเป็นหลายรูป
 *   เรียกเองได้: TablePNG.save(tableElement, ชื่อไฟล์ไม่มีนามสกุล)
 *
 * ทุกการส่งออกมีข้อความ "อัปเดตล่าสุด 24 ธันวาคม 2569 20:57 น." (เวลาของข้อมูลชุดล่าสุดจาก DATA.updatedAt ไม่ใช่เวลาที่กด)
 * หัวรูปมีบรรทัดยอดจริงและแหล่งผลงาน ท้ายรูปและท้ายไฟล์มีบรรทัดที่เหลือใน SOURCES (เว็บอื่นเปลี่ยนได้ด้วย window.EXPORT_SOURCES) คำอธิบายการ์ดและหมายเหตุอยู่ที่หัวรูป
 *   PNG ตาราง: หัวรูป · Excel ที่เรียก xlsx(aoa,name): บรรทัดหัวอยู่แถวบน เวลาและแหล่งที่เหลืออยู่แถวท้าย · พิมพ์/PDF: บนสุดของเนื้อหา  (สามอย่างนี้อัตโนมัติ)
 *   PNG อินโฟกราฟิก: infographic.js เรียก exportStamp() ให้ · CSV และคัดลอก: ครอบข้อมูลด้วย TablePNG.withStamp(aoa) เอง
 */
(function () {
  'use strict';
  var OUT_W = 3840, OUT_H = 2160, PAGE_ROWS = 240, MAX_COLS = 8, PAD = 32, GAP = 16;
  var SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  /** 'อัปเดตล่าสุด 24 ธันวาคม 2569 20:57 น.' จากค่าที่หน้าเว็บแสดง ไม่มีข้อมูล = N/A */
  function stamp() {
    var iso = window.DATA && window.DATA.updatedIso; // มีเวลาดิบ: เขียนแบบเดียวกับหัวรายงาน (มีชื่อวัน)
    if (iso && window.HCInfographic) return 'อัปเดตล่าสุด ' + window.HCInfographic.asOf(iso).replace(/^อัปเดตล่าสุด /, '');
    var at = (window.DATA && window.DATA.updatedAt) || text(document.querySelector('#meta b')) || 'N/A';
    SHORT.forEach(function (m, i) { at = String(at).replace(' ' + m + ' ', ' ' + FULL[i] + ' '); });
    return 'อัปเดตล่าสุด ' + at;
  }
  var SOURCES = ['แหล่งข้อมูลผลงาน: Doctor Assist กระทรวงสาธารณสุข', 'ยอดลงทะเบียนจริง (หักยกเลิกแล้ว)',
    'แหล่งข้อมูลประชากรเป้าหมาย: Person HDC. สสจ.มส. ณ พ.ย.2569', 'พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง'];
  /* บรรทัดที่อยู่หัวรูป (เปลี่ยนได้ด้วย window.EXPORT_LEAD) ท้ายรูปจึงไม่พิมพ์ซ้ำ Excel/CSV/คัดลอกวางไว้แถวบนของไฟล์ */
  function lead() { return window.EXPORT_LEAD || SOURCES.slice(0, 2).reverse(); }
  function footLines() { return sources().filter(function (s) { return lead().indexOf(s) < 0; }); }
  function sources() { return window.EXPORT_SOURCES || SOURCES; }
  function rowsOf(list) { return list.map(function (s) { return [s]; }); }
  function withStamp(aoa) { return rowsOf(lead()).concat([[]], aoa, [[], [stamp()]], rowsOf(footLines())); }

  var CSS = '.tp-print{display:none}@media print{.tp-print{display:block;text-align:right;font-weight:700;margin:0 0 8px}}' +
    '.tp-sheet table th,.tp-sheet table td{position:static!important}' +
    '.tp-sheet .l0,.tp-sheet .heat-legend .l0{box-shadow:none!important;background:#F8FAFC!important;outline:1px solid #E2E8F0;outline-offset:-1px}' +
    '.tp-sheet .na{background:#F1F5F9!important}' +
    '.tp-sheet{position:absolute;left:-100000px;top:0;box-sizing:border-box;padding:' + PAD + 'px;background:#fff;color:#0F172A;display:flex;flex-direction:column;font-family:"Noto Sans Thai",sans-serif}' +
    '.tp-head{border-radius:12px;padding:12px 18px;margin-bottom:12px;color:#fff;background:linear-gradient(135deg,#1E3A8A,#2563EB 45%,#0F766E)}' +
    '.tp-head h2{margin:0;font-size:22px;line-height:1.5;color:#fff}.tp-head p{margin:0;font-size:14px;line-height:1.6}.tp-head p.tp-note{font-size:11px;opacity:.9}' +
    '.tp-sheet .heat-legend{margin-bottom:10px}' +
    '.tp-body{flex:1;display:flex;flex-direction:column;justify-content:center}' +
    '.tp-cols{display:flex;gap:' + GAP + 'px;align-items:flex-start;justify-content:center}' +
    '.tp-sheet table{width:auto;flex:1 1 auto;margin:0}' +
    '.tp-sheet th,.tp-sheet td{white-space:nowrap}' +
    '.tp-sheet table:not(.heat){border:1px solid #E2E8F0}' +
    '.tp-sheet button{font:inherit;color:inherit;background:none;border:0;padding:0}' +
    '.tp-chart{display:block;margin:0 auto}' +
    '.tp-foot{margin-top:12px;font-size:12px;line-height:1.7;color:#475569;text-align:center}';

  function text(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function all(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function make(tag, cls, txt) { var d = document.createElement(tag); if (cls) d.className = cls; if (txt) d.textContent = txt; return d; }

  /** ข้อความประกอบรูป: ชื่อการ์ด ตัวกรองที่เลือก เวลาของข้อมูล และหมายเหตุ */
  function context(table) {
    var card = table.closest('.card'), content = document.getElementById('content') || document.body;
    var picked = all(content, '.filterbar select').map(function (s) {
      var opt = s.options[s.selectedIndex], label = s.closest('label') || s.parentNode;
      var name = text(label.querySelector('.flabel,span,b')), value = opt ? text(opt) : '';
      return value && !/^(ทุก|ทั้ง|อัตโนมัติ)/.test(value) ? (name ? name + ': ' : '') + value : '';
    }).filter(Boolean);
    var subs = card ? all(card, '.card-sub') : [];
    var site = window.SITE || {};
    return {
      title: text(card && card.querySelector('h3')) || document.title,
      site: site.title || document.title,
      info: [text(content.querySelector('.range-note'))].concat(picked).filter(Boolean).join(' · '),
      legend: card && table.classList.contains('heat') ? card.querySelector('.heat-legend') : null,
      notes: subs.map(function (s) { return text(s).replace(/ · กด.*$/, ''); }).concat(all(content, '.note > div').map(text)).filter(Boolean)
    };
  }

  /** สร้างหน้า 1 รูป: แถวช่วง [from,to) แบ่งเป็น n คอลัมน์ หัวตารางซ้ำทุกคอลัมน์ ยอดรวมอยู่ท้ายสุด */
  function sheet(table, info, rows, n, last, page, pages) {
    var el = make('div', 'tp-sheet'), head = make('div', 'tp-head');
    head.appendChild(make('h2', '', info.title + (pages > 1 ? ' (' + page + '/' + pages + ')' : '')));
    head.appendChild(make('p', '', info.site));
    if (info.info) head.appendChild(make('p', '', info.info));
    lead().forEach(function (l) { head.appendChild(make('p', 'tp-lead', l)); });
    head.appendChild(make('p', 'tp-stamp', stamp()));
    if (info.notes.length) head.appendChild(make('p', 'tp-note', info.notes.join(' · ')));
    el.appendChild(head);
    if (info.legend) el.appendChild(info.legend.cloneNode(true));
    var body = make('div', 'tp-body'), cols = make('div', 'tp-cols'), per = Math.ceil(rows.length / n) || 1;
    for (var i = 0; i < n && (i === 0 || i * per < rows.length); i++) {
      var t = table.cloneNode(false);
      if (table.tHead) t.appendChild(table.tHead.cloneNode(true));
      var tb = document.createElement('tbody');
      rows.slice(i * per, (i + 1) * per).forEach(function (r) { tb.appendChild(r.cloneNode(true)); });
      t.appendChild(tb);
      if (table.tFoot && last && (i + 1) * per >= rows.length) t.appendChild(table.tFoot.cloneNode(true));
      cols.appendChild(t);
    }
    body.appendChild(cols); el.appendChild(body);
    var foot = make('div', 'tp-foot');
    footLines().forEach(function (f) { foot.appendChild(make('div', '', f)); });
    el.appendChild(foot);
    return el;
  }

  /** เลือกจำนวนคอลัมน์ที่ทำให้ตัวหนังสือใหญ่ที่สุดในกรอบ 16:9 แล้วคืนหน้าที่จัดเสร็จ */
  function layout(table, info, rows, last, page, pages) {
    var best = null;
    for (var n = 1; n <= MAX_COLS && (n === 1 || rows.length / n >= 6); n++) {
      var el = sheet(table, info, rows, n, last, page, pages);
      el.style.width = 'max-content';
      document.body.appendChild(el);
      var width = Math.max(960, el.offsetWidth);
      el.style.width = width + 'px';
      width = Math.ceil(Math.max(width, el.offsetHeight * 16 / 9));
      el.remove();
      if (!best || width < best.width) best = { n: n, width: width };
    }
    var out = sheet(table, info, rows, best.n, last, page, pages), w = best.width;
    out.style.width = w + 'px';
    document.body.appendChild(out);
    var h = Math.ceil(w * 9 / 16), spare = h - out.offsetHeight;
    if (spare > 0) all(out, 'table').forEach(function (t) { t.style.height = Math.min(t.offsetHeight + spare, t.offsetHeight * 1.8) + 'px'; });
    out.style.height = h + 'px';
    return out;
  }

  function draw(el, filename) {
    var w = el.offsetWidth;
    return window.html2canvas(el, { scale: OUT_W / w, backgroundColor: '#FFFFFF', windowWidth: Math.max(1600, w + 100) }).then(function (cv) {
      var out = document.createElement('canvas'); out.width = OUT_W; out.height = OUT_H;
      var g = out.getContext('2d'), k = Math.min(OUT_W / cv.width, OUT_H / cv.height);
      g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, OUT_W, OUT_H);
      g.drawImage(cv, (OUT_W - cv.width * k) / 2, (OUT_H - cv.height * k) / 2, cv.width * k, cv.height * k); // ย่อขยายเท่ากันสองแกน ไม่ยืด
      var a = document.createElement('a'); a.href = out.toDataURL('image/png'); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    });
  }

  function save(table, name) {
    if (!table || !window.html2canvas) { alert('โหลดส่วนส่งออกภาพไม่ได้'); return Promise.resolve(); }
    var info = context(table), rows = all(table, ':scope > tbody > tr'), pages = Math.max(1, Math.ceil(rows.length / PAGE_ROWS));
    var chain = Promise.resolve();
    for (var p = 0; p < pages; p++) {
      (function (p) {
        chain = chain.then(function () {
          var el = layout(table, info, rows.slice(p * PAGE_ROWS, (p + 1) * PAGE_ROWS), p === pages - 1, p + 1, pages);
          var done = function () { el.remove(); };
          return draw(el, name + (pages > 1 ? '-' + (p + 1) : '') + '.png').then(done, function (e) { done(); throw e; });
        });
      })(p);
    }
    return chain;
  }

  /** สร้างกราฟเดิมใหม่นอกจอในกรอบ 16:9 (ค่าและป้ายชุดเดียวกัน) แล้วคืนเป็นรูป */
  function renderChart(chart, width, height, ratio) {
    var cfg = chart.config, options = Object.assign({}, cfg.options, { responsive: false, animation: false, devicePixelRatio: ratio });
    var labels = (cfg.data.labels || []).slice();
    if (labels.length <= 62 && options.scales && options.scales.x) // ให้ป้ายแกนครบทุกค่า
      options.scales = Object.assign({}, options.scales, { x: Object.assign({}, options.scales.x, { ticks: Object.assign({}, options.scales.x.ticks, { autoSkip: false }) }) });
    var cv = document.createElement('canvas'); cv.width = width; cv.height = height;
    var copy = new window.Chart(cv, { type: cfg.type, options: options,
      data: { labels: labels, datasets: cfg.data.datasets.map(function (d) { return Object.assign({}, d, { data: d.data.slice() }); }) } });
    var url = cv.toDataURL('image/png');
    copy.destroy();
    return url;
  }

  function saveChart(canvas, name) {
    var chart = window.Chart && window.Chart.getChart(canvas);
    if (!chart || !window.html2canvas) { alert('โหลดส่วนส่งออกภาพไม่ได้'); return Promise.resolve(); }
    var info = context(canvas), count = (chart.config.data.labels || []).length;
    var w = Math.max(1280, count * 22), h = Math.round(w * 9 / 16);
    var el = make('div', 'tp-sheet'), head = make('div', 'tp-head'), body = make('div', 'tp-body'), foot = make('div', 'tp-foot');
    head.appendChild(make('h2', '', info.title));
    head.appendChild(make('p', '', info.site));
    if (info.info) head.appendChild(make('p', '', info.info));
    lead().forEach(function (l) { head.appendChild(make('p', 'tp-lead', l)); });
    head.appendChild(make('p', 'tp-stamp', stamp()));
    if (info.notes.length) head.appendChild(make('p', 'tp-note', info.notes.join(' · ')));
    footLines().forEach(function (f) { foot.appendChild(make('div', '', f)); });
    el.appendChild(head); el.appendChild(body); el.appendChild(foot);
    el.style.width = w + 'px';
    document.body.appendChild(el);
    var cw = w - 2 * PAD, ch = Math.max(240, h - el.offsetHeight);
    var img = make('img', 'tp-chart');
    var done = function () { el.remove(); };
    img.style.width = cw + 'px'; img.style.height = ch + 'px';
    img.src = renderChart(chart, cw, ch, OUT_W / w);
    body.appendChild(img);
    el.style.height = h + 'px';
    return img.decode().then(function () { return draw(el, name + '.png'); }).then(done, function (e) { done(); throw e; });
  }

  /** ตารางของแถบปุ่ม: พี่น้องถัดไปของแถบ ถ้าไม่มีใช้ตารางแรกในการ์ด */
  function tableOf(bar) {
    for (var s = bar.nextElementSibling; s; s = s.nextElementSibling) {
      var t = s.matches('table') ? s : s.querySelector('table');
      if (t) return t;
    }
    var card = bar.closest('.card');
    return card ? card.querySelector('table') : null;
  }
  function fileName() {
    var page = (location.hash.replace(/^#/, '') || 'table').replace(/[^A-Za-z0-9]+/g, '-');
    var now = new Date(Date.now() + 7 * 3600000).toISOString();
    return page + '-' + now.slice(0, 10) + '-' + now.slice(11, 19).replace(/:/g, ''); // ชื่ออังกฤษ: บางเบราว์เซอร์ทิ้งชื่อไฟล์ภาษาไทย
  }
  function button(run) {
    var btn = make('button', 'btn btn-soft', 'PNG');
    btn.type = 'button';
    btn.onclick = function () {
      btn.disabled = true; btn.textContent = 'กำลังสร้างรูป';
      var reset = function () { btn.disabled = false; btn.textContent = 'PNG'; };
      run().then(reset, function () { reset(); alert('สร้างรูปไม่สำเร็จ'); });
    };
    return btn;
  }
  function attach() {
    all(document, 'canvas').forEach(function (cv) {
      var box = cv.parentNode;
      if (box.getAttribute('data-tp') || !cv.closest('.card') || !window.Chart || !window.Chart.getChart(cv)) return;
      box.setAttribute('data-tp', '1');
      var bar = make('div', 'tools');
      var btn = button(function () { return saveChart(cv, 'chart-' + fileName()); });
      btn.className += ' tp-chart-png'; btn.title = 'บันทึกกราฟเป็นรูป 16:9';
      bar.appendChild(btn);
      box.parentNode.insertBefore(bar, box);
    });
    all(document, 'button').forEach(function (b) {
      var bar = b.parentNode;
      if (bar.getAttribute('data-tp') || !/Excel|CSV|คัดลอก/.test(b.textContent) || bar.closest('.ig-grid') || !tableOf(bar)) return;
      bar.setAttribute('data-tp', '1');
      var btn = button(function () { return save(tableOf(bar), fileName()); });
      btn.className += ' tp-png'; btn.title = 'บันทึกตารางเป็นรูป 16:9';
      btn.style.marginLeft = getComputedStyle(bar).columnGap === 'normal' ? '8px' : '0';
      bar.appendChild(btn);
    });
  }
  function start() {
    var plain = window.xlsx; // ฟังก์ชันกลางของแม่แบบ: เติมเวลาอัปเดตท้ายชีตทุกครั้ง
    if (typeof plain === 'function') window.xlsx = function (aoa, name) { return plain(withStamp(aoa), name); };
    window.addEventListener('beforeprint', function () {
      var content = document.getElementById('content');
      if (!content) return;
      var line = content.querySelector(':scope > .tp-print') || content.insertBefore(make('div', 'tp-print'), content.firstChild);
      line.textContent = '';
      [stamp()].concat(sources()).forEach(function (s) { line.appendChild(make('div', '', s)); });
    });
    var style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
    attach();
    new MutationObserver(attach).observe(document.body, { childList: true, subtree: true });
  }
  window.TablePNG = { save: save, saveChart: saveChart, stamp: stamp, withStamp: withStamp };
  window.exportStamp = stamp;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
