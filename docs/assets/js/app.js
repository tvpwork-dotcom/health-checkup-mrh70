/* Dashboard กำกับติดตาม HEALTH CHECKUP 2570 อำเภอแม่สะเรียง — หน้าสาธารณะ (อ่านอย่างเดียว)
 * สูตรอยู่ใน core.js และ district.js ไฟล์นี้ทำหน้าที่แสดงผลเท่านั้น
 */
(function () {
  'use strict';
  var C = window.HCCore, D = window.HCDistrict, CFG = window.DASHBOARD_CONFIG || {};
  var COLOR = { base: '#2563EB', prov: '#14B8A6', reg: '#EC4899', other: '#CBD5E1' };
  var AGE_COLORS = ['#3B82F6', '#14B8A6', '#10B981', '#F59E0B', '#F97316', '#8B5CF6', '#EC4899'];
  var BASE_LABEL = 'แม่สะเรียง (ฐาน)', PROV_LABEL = 'เฉลี่ยต่ออำเภอ จังหวัด', REG_LABEL = 'เฉลี่ยต่ออำเภอ เขต 1';
  var TABS = [
    ['perf', 'Monitor ผลการดำเนินงาน', 'fa-calendar-days'], ['monitor', 'ภาพรวมกำกับติดตาม', 'fa-gauge-high'], ['onepage', 'สรุปผู้บริหาร One Page', 'fa-file-image'], ['compare', 'เทียบจังหวัดและเขต', 'fa-scale-balanced'], ['trend', 'แนวโน้ม', 'fa-arrow-trend-up'],
    ['demography', 'อายุและเพศ', 'fa-users'], ['status', 'การยกเลิก', 'fa-user-xmark'], ['facility', 'หน่วยบริการ', 'fa-hospital'], ['data', 'ข้อมูลและคุณภาพ', 'fa-database']
  ];
  var DS = null, MD = null, S = null, charts = {}, tables = {}, queue = [], sortState = {};
  var closed = {}, kpiLog = [];
  var tabState; // แท็บที่หลังบ้านปิด (window.MSTabs จาก site-gate.js) undefined = ยังรอค่า
  var view = { scope: 'range', from: '', to: '', size: 25, pg: 1, month: '', layout: 'p169', trend: 'daily', unit: '', type: '', state: '', search: '' };
  var $ = function (id) { return document.getElementById(id); };

  // ------------------------------------------------------------ รูปแบบตัวเลข
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function none(v) { return v === null || v === undefined || (typeof v === 'number' && !isFinite(v)); }
  function fix(v, n) { return Number(v).toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n }); }
  function n0(v) { return none(v) ? 'N/A' : fix(v, 0); }
  function n1(v) { return none(v) ? 'N/A' : fix(v, 1); }
  function p1(v) { return none(v) ? 'N/A' : fix(v, 1) + '%'; }
  /** ค่าเฉลี่ยแสดงทศนิยม 1 ตำแหน่ง ยอดจริงแสดงจำนวนเต็ม */
  function num(v) { return none(v) ? 'N/A' : Number.isInteger(v) ? n0(v) : n1(v); }
  function signed(v, f) { return none(v) ? 'N/A' : (v > 0 ? '+' : '') + (f || num)(v); }
  function sgp(v) { return signed(v, p1); }
  function fmtRow(row, v) { return row.unit === '%' ? p1(v) : num(v); }
  function diffText(row, d) { return none(d) ? 'N/A' : signed(d, row.unit === '%' ? n1 : num) + (row.unit === '%' ? ' จุด' : ''); }
  /** ข้อความเทียบ "แม่สะเรียง สูงกว่า/ต่ำกว่า ค่าเปรียบเทียบ" */
  function against(base, other, unit, label) {
    if (none(base) || none(other)) return '<span class="same">' + esc(label) + ': N/A</span>';
    var d = base - other, cls = Math.abs(d) < 0.05 ? 'same' : d > 0 ? 'up' : 'down';
    var word = cls === 'same' ? 'เท่ากับ' : d > 0 ? '▲ สูงกว่า' : '▼ ต่ำกว่า';
    return '<span class="' + cls + '">' + word + '</span> ' + esc(label) + ' ' + (unit === '%' ? p1(other) : num(other));
  }
  function phrase(base, other, unit) {
    if (none(base) || none(other)) return 'เทียบไม่ได้ (N/A)';
    var d = base - other;
    if (Math.abs(d) < 0.05) return 'เท่ากัน';
    return (d > 0 ? 'สูงกว่า' : 'ต่ำกว่า') + ' ' + (unit === '%' ? n1(Math.abs(d)) + ' จุด' : num(Math.abs(d)) + ' ' + unit);
  }

  // ------------------------------------------------------------ ตัวกรอง
  function flt() { return { i0: S.i0, i1: S.i1, status: S.status, age: -1, gender: '' }; }
  function defaults() { return { i0: 0, i1: DS.dates.length - 1, status: 'total' }; }
  function opt(v, t, sel) { return '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(t) + '</option>'; }
  /** ปฏิทินของแท็บ Monitor: เลือกปี พ.ศ. แล้วเลือก 1 เดือน หรือทั้งปี; view.month = 'YYYY-MM' | 'YYYY-all' | '' (เดือนล่าสุดที่มีข้อมูล) */
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function months() { return uniq(DS.dates.map(function (d) { return d.slice(0, 7); })); }
  function years() { return uniq(months().map(function (m) { return m.slice(0, 4); })); }
  function isYear(p) { return p.slice(5) === 'all'; }
  function period() {
    var v = view.month, a = months();
    if (a.indexOf(v) >= 0 || (v && isYear(v) && years().indexOf(v.slice(0, 4)) >= 0)) return v;
    return a[a.length - 1];
  }
  function monthText(m) { return D.dateFull(m + '-01').replace(/^\d+ /, ''); }
  function beYear(p) { return Number(p.slice(0, 4)) + 543; }
  function periodText(p) { return isYear(p) ? 'ทั้งปี ' + beYear(p) : monthText(p); }
  function daysOf(key) { var out = []; DS.dates.forEach(function (d, i) { if (d.indexOf(key) === 0) out.push(i); }); return out; }
  function monthShort(m) { return D.dateShort(m + '-01').split(' ')[1]; }
  /** วันข้อมูลที่ยังดึงระหว่างวัน: 'วันที่ ณ เวลา HH:MM น.' ตามเวลาดึงข้อมูล (เวลาไทย) */
  function asAt() {
    var at = DS.fetched_at || DS.published_at;
    return D.dateFull(DS.partial_date) + (at ? ' ณ เวลา ' + new Date(new Date(at).getTime() + 7 * 3600e3).toISOString().slice(11, 16) + ' น.' : '');
  }
  /** คอลัมน์ของปฏิทิน: รายวันของเดือนที่เลือก หรือ 12 เดือนของปีที่เลือก (เดือนที่ไม่มีข้อมูล = ไม่มีวัน) */
  function heatColumns(p) {
    var partial = function (idx) { return idx.some(function (i) { return DS.dates[i] === DS.partial_date; }); };
    if (isYear(p)) return ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map(function (n) {
      var key = p.slice(0, 4) + '-' + n, idx = daysOf(key);
      return { idx: idx, label: monthText(key), big: monthShort(key), small: String(beYear(p)), partial: partial(idx), weekend: false };
    });
    return daysOf(p).map(function (i) {
      var d = DS.dates[i], w = new Date(d + 'T00:00:00Z').getUTCDay();
      return { idx: [i], label: D.dateFull(d), short: D.dateShort(d), big: String(Number(d.slice(8))), small: D.dateAxis(d).replace(/^\d+ /, ''), partial: partial([i]), weekend: w === 0 || w === 6 };
    });
  }
  function rangeText() { return D.dateFull(DS.dates[S.i0]) + ' – ' + D.dateFull(DS.dates[S.i1]); }
  function measureText() { return C.STATUS_LABEL[S.status]; }
  /** ดัชนีวันเริ่มของปุ่มช่วงด่วน (all, month = เดือนของวันล่าสุด, หรือจำนวนวันย้อนหลัง) */
  function rangeStart(n) {
    var last = DS.dates.length - 1;
    if (n === 'all') return 0;
    if (n === 'month') { var m = DS.dates[last].slice(0, 7); for (var i = 0; i <= last; i++) if (DS.dates[i].slice(0, 7) === m) return i; }
    return Math.max(0, last - Number(n) + 1);
  }
  function syncForm() {
    var d = DS.dates;
    var days = d.map(function (x) { return opt(x, D.dateFull(x), false); }).join('');
    $('fStart').innerHTML = days; $('fEnd').innerHTML = days;
    $('fStart').value = d[S.i0]; $('fEnd').value = d[S.i1];
    if (window.HCDatePicker) window.HCDatePicker.refresh();
    $('fStatus').innerHTML = Object.keys(C.STATUS_LABEL).map(function (k) { return opt(k, C.STATUS_LABEL[k], S.status === k); }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-range]'), function (b) {
      var last = d.length - 1, on = S.i1 === last && S.i0 === rangeStart(b.dataset.range);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
  }
  function apply() {
    var i0 = DS.dates.indexOf($('fStart').value), i1 = DS.dates.indexOf($('fEnd').value);
    if (i0 < 0 || i1 < 0 || i0 > i1) { $('filterNote').textContent = 'ช่วงวันที่ไม่ถูกต้อง (ต้องอยู่ในช่วงข้อมูล และวันเริ่มไม่เกินวันสิ้นสุด)'; return; }
    $('filterNote').textContent = '';
    S.i0 = i0; S.i1 = i1; S.status = $('fStatus').value;
    syncForm(); render();
  }

  /** อนุกรมจาก core พร้อมป้ายวันที่แบบมีปี พ.ศ. */
  function series(e, ds, f, mode) {
    return C.series(e, ds, f, mode).map(function (x) {
      x.label = mode === 'monthly' ? D.dateFull(x.key + '-01').replace(/^\d+ /, '') : (mode === 'weekly' ? 'สัปดาห์ ' : '') + D.dateAxis(mode === 'weekly' && ds.dates.indexOf(x.key) < f.i0 ? ds.dates[f.i0] : x.key);
      return x;
    });
  }

  // ------------------------------------------------------------ การ์ด กราฟ ตาราง
  function card(color, cls, title, sub, body) {
    body.replace(/data-tid="([^"]+)"/g, function (m, id) { if (tables[id]) tables[id].title = title; return m; });
    return '<article class="card card-top-' + color + ' ' + (cls || 'col-12') + '"><div class="card-head"><div><h3>' + esc(title) + '</h3><div class="card-sub">' + esc(sub || (rangeText() + ' · ' + measureText())) + '</div></div></div>' + body + '</article>';
  }
  function analysis(items) {
    items = items.filter(Boolean);
    return items.length ? '<div class="chart-analysis"><h5><i class="fa-solid fa-magnifying-glass-chart"></i> วิเคราะห์จากข้อมูล</h5><ul class="insight-list">' + items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>' : '';
  }
  /** แปลงข้อมูลของกราฟเป็นคอลัมน์และแถว เพื่อแสดงและส่งออก */
  function chartData(cfg) {
    var sets = cfg.tableSets || cfg.datasets;
    var f = cfg.unit === '%' ? p1 : num;
    return {
      cols: [T(cfg.x || 'รายการ')].concat(sets.map(function (d) { return N(d.label + (cfg.unit === '%' ? ' (%)' : ''), f); })),
      rows: cfg.labels.map(function (l, i) { return [D.longYear(l)].concat(sets.map(function (d) { var v = d.data[i]; return v === undefined ? null : v; })); })
    };
  }
  /** ตารางข้อมูลใต้กราฟ (ซ่อน/แสดงได้) พร้อมปุ่ม Excel CSV คัดลอก */
  function dataBlock(id, cols, rows, collapsed) {
    var shut = closed[id] === undefined ? !!collapsed : closed[id];
    return '<details class="data" data-tid="' + id + '"' + (shut ? '' : ' open') + '><summary><i class="fa-solid fa-table"></i> ตารางข้อมูล (' + n0(rows.length) + ' แถว)</summary>' + table(id, 'ข้อมูลและส่งออก', cols, rows) + '</details>';
  }
  function chart(id, cfg) {
    queue.push({ id: id, cfg: cfg });
    var data = '';
    if (cfg.mini) tables[id] = Object.assign({ title: id }, chartData(cfg));
    else if (!cfg.noTable) { var t = chartData(cfg); data = dataBlock(id, t.cols, t.rows, cfg.collapsed); }
    var h = cfg.height || (cfg.horizontal ? Math.max(260, cfg.labels.length * (cfg.stacked ? 28 : 15 * cfg.datasets.length + 12) + 70) : 300);
    var box = '<div class="chart-box" data-tp="1" style="height:' + h + 'px' + (cfg.minWidth ? ';min-width:' + cfg.minWidth + 'px' : '') + '"><canvas id="' + id + '" role="img" aria-label="กราฟ"></canvas></div>';
    return '<div class="tools no-print"><span class="card-sub">หน่วย: ' + esc(cfg.unit || 'คน') + '</span><button class="source-btn" data-png="' + id + '"><i class="fa-solid fa-image"></i> PNG</button></div>' +
      (cfg.minWidth ? '<div class="scroll-x">' + box + '</div>' : box) + data;
  }
  function drawChart(id, cfg) {
    var el = $(id);
    if (!el || !window.Chart) return;
    var fmt = cfg.unit === '%' ? p1 : num;
    var line = cfg.type === 'line', many = line && cfg.labels.length > 12;
    var tallest = Math.max.apply(null, cfg.labels.map(function (_, i) { return cfg.datasets.reduce(function (a, d) { return a + (d.data[i] || 0); }, 0); }).concat([0]));
    var sets = cfg.datasets.map(function (d) {
      var color = d.colors || d.color || COLOR.base;
      var o = { label: d.label, data: d.data, backgroundColor: color, borderColor: color, borderRadius: line ? 0 : 5, maxBarThickness: 34 };
      if (line) { o.borderWidth = d.thick ? 4 : 2; o.tension = 0.25; o.pointRadius = 2; o.spanGaps = true; o.borderDash = d.dash || []; }
      return o;
    });
    var value = { beginAtZero: true, grace: cfg.stacked ? 0 : '12%', grid: { color: '#EEF2F7' } };
    var cat = { grid: { display: false } };
    if (cfg.horizontal) cat.ticks = cfg.mini ? { autoSkip: false, font: { size: 10 } } : { autoSkip: false };
    charts[id] = new window.Chart(el, {
      type: cfg.type || 'bar',
      data: { labels: cfg.labels, datasets: sets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false, devicePixelRatio: cfg.mini ? 3 : window.devicePixelRatio, indexAxis: cfg.horizontal ? 'y' : 'x',
        scales: cfg.horizontal ? { x: Object.assign({ stacked: !!cfg.stacked }, value), y: Object.assign({ stacked: !!cfg.stacked }, cat) } : { x: Object.assign({ stacked: !!cfg.stacked }, cat), y: Object.assign({ stacked: !!cfg.stacked }, value) },
        layout: { padding: { top: 16, right: cfg.horizontal ? 24 : 4 } },
        plugins: {
          legend: { display: sets.length > 1, position: 'bottom', labels: cfg.mini ? { boxWidth: 10, boxHeight: 8, padding: 6, font: { size: 10 } } : {} },
          tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + fmt(c.raw); } } },
          datalabels: cfg.stacked ? { color: '#fff', font: { size: 10, weight: '700' }, display: function (c) { var v = c.dataset.data[c.dataIndex]; return v > 0 && v >= tallest * 0.06; }, formatter: fmt }
            : { anchor: 'end', align: line ? 'top' : 'end', offset: 1, clamp: true, color: '#334155', font: { size: 10, weight: '700' }, display: function (c) { var v = c.dataset.data[c.dataIndex]; if (v === null) return false; if (cfg.mini && (!v || (sets.length > 1 && c.datasetIndex > 0))) return false; return many ? (c.datasetIndex === 0 ? 'auto' : false) : true; }, formatter: fmt }
        }
      }
    });
  }
  /** cols: [{t, num, f}], rows: ค่าจริง, o: {html:{col:fn(v,rowIndex)}, rowClass:fn} */
  function table(id, title, cols, rows, o) {
    o = o || {};
    var st = sortState[id];
    var order = rows.map(function (_, i) { return i; });
    if (st) order.sort(function (a, b) {
      var x = rows[a][st.c], y = rows[b][st.c];
      if (x === y) return a - b;
      if (x === null) return 1; if (y === null) return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'th', { numeric: true })) * st.d;
    });
    tables[id] = { title: title, cols: cols, rows: order.map(function (i) { return rows[i]; }) };
    var head = '<tr>' + cols.map(function (c, i) { return '<th class="' + (c.num ? 'num' : '') + '" data-sort="' + id + ':' + i + '">' + esc(c.t) + (st && st.c === i ? (st.d > 0 ? ' ▲' : ' ▼') : '') + '</th>'; }).join('') + '</tr>';
    var shown = o.page ? order.slice(o.page.start, o.page.start + o.page.size) : order;
    var body = shown.map(function (ri) {
      return '<tr class="' + (o.rowClass ? o.rowClass(ri) : '') + '">' + cols.map(function (c, i) {
        var v = rows[ri][i];
        var text = o.html && o.html[i] ? o.html[i](v, ri) : c.f ? c.f(v) : v === null ? 'N/A' : esc(v);
        return '<td class="' + (c.num ? 'num' : '') + '">' + text + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return exportBar(id, title) + '<div class="table-wrap"><table class="t"><thead>' + head + '</thead><tbody>' + (body || '<tr><td colspan="' + cols.length + '">ไม่มีข้อมูลตามตัวกรอง</td></tr>') + '</tbody></table></div>';
  }
  function exportBar(id, title) {
    return '<div class="tools no-print"><b style="margin-right:auto"><i class="fa-solid fa-table"></i> ' + esc(title) + '</b><button class="source-btn btn-xlsx" data-x="xlsx:' + id + '">Excel</button><button class="source-btn" data-x="csv:' + id + '">CSV</button><button class="source-btn" data-x="copy:' + id + '">คัดลอก</button></div>';
  }
  function T(t) { return { t: t }; }
  function N(t, f) { return { t: t, num: true, f: f || num }; }
  /** ตารางของการ์ดตัวเลขสรุปที่เพิ่งวาด */
  function kpiData(id) {
    var plain = function (h) { return String(h || '').replace(/<br\s*\/?>/g, ' · ').replace(/<[^>]*>/g, '').trim(); };
    var rows = kpiLog.map(function (k) {
      var v = plain(k.value);
      return [k.title, /^-?[\d,]+(\.\d+)?$/.test(v) ? Number(v.replace(/,/g, '')) : v, plain(k.unit), plain(k.extra)];
    });
    var extra = rows.some(function (r) { return r[3]; });
    kpiLog = [];
    var cols = [T('รายการ'), N('ค่า', function (v) { return typeof v === 'number' ? num(v) : esc(v); }), T('หน่วย / รายละเอียด')].concat(extra ? [T('เทียบค่าเฉลี่ย')] : []);
    var html = '<div class="card kpi-data col-12">' + dataBlock(id, cols, extra ? rows : rows.map(function (r) { return r.slice(0, 3); }), true) + '</div>';
    tables[id].title = 'ตัวเลขสรุป ' + TABS.filter(function (x) { return x[0] === tabId(); })[0][1];
    return html;
  }
  function kpi(title, value, unit, icon, extra) {
    kpiLog.push({ title: title, value: value, unit: unit, extra: extra });
    return '<div class="kpi"><i class="fa-solid ' + icon + ' kpi-ico"></i><div class="kpi-title">' + esc(title) + '</div><div class="kpi-value">' + value + '</div><div class="kpi-unit">' + esc(unit || '') + '</div>' + (extra || '') + '</div>';
  }
  function vs(row) { return '<span class="vs">' + against(row.base, row.prov.v, row.unit, 'เฉลี่ยจังหวัด') + '<br>' + against(row.base, row.reg.v, row.unit, 'เฉลี่ยเขต 1') + '</span>'; }
  /** สรุป 3 ยอด (ก่อนหักยกเลิก = จริง + ยกเลิก) ของอำเภอและจังหวัด ตามช่วงวันที่ ไม่ขึ้นกับตัวกรองสถานะ */
  var TRI = ['ลงทะเบียนก่อนหักยกเลิก', 'ลงทะเบียนจริง', 'ยกเลิก'];
  function tripleList() {
    return [['อำเภอแม่สะเรียง', MD.base], ['จังหวัดแม่ฮ่องสอน', MD.E.province]].map(function (x) { return { name: x[0], m: C.metrics(x[1], DS, flt()) }; });
  }
  function tripleTable() {
    return {
      cols: [T('พื้นที่'), N(TRI[0]), N(TRI[1]), N(TRI[2]), N('ร้อยละจริง', p1), N('ร้อยละยกเลิก', p1)],
      rows: tripleList().map(function (x) { return [x.name, x.m.total, x.m.active, x.m.cancelled, C.pct(x.m.active, x.m.total), x.m.cancelRate]; })
    };
  }
  function tripleBand() {
    var list = tripleList(), m = list[0].m, p = list[1].m, ok = m.total > 0 && m.cancelled !== null;
    var box = '<div class="tri"><div class="tri-nums">' +
      '<div class="tri-total"><span>' + TRI[0] + '</span><b>' + n0(m.total) + '</b></div><i>=</i>' +
      '<div class="tri-active"><span>' + TRI[1] + '</span><b>' + n0(m.active) + '</b><em>' + p1(C.pct(m.active, m.total)) + '</em></div><i>+</i>' +
      '<div class="tri-cancel"><span>' + TRI[2] + '</span><b>' + n0(m.cancelled) + '</b><em>' + p1(m.cancelRate) + '</em></div></div>' +
      '<div class="tri-bar" aria-hidden="true">' + (ok ? '<i class="a" style="width:' + (m.active / m.total * 100) + '%"></i><i class="c" style="width:' + (m.cancelled / m.total * 100) + '%"></i>' : '') + '</div></div>';
    var cmp = '<div class="tri-cmp">เทียบ' + esc(list[1].name) + ': ' + TRI[0] + ' <b class="t">' + n0(p.total) + '</b> · ' + TRI[1] + ' <b class="a">' + n0(p.active) + '</b> (' + p1(C.pct(p.active, p.total)) + ') · ' + TRI[2] + ' <b class="c">' + n0(p.cancelled) + '</b> (' + p1(p.cancelRate) + ')</div>';
    var t = tripleTable(), block = dataBlock('tTriple', t.cols, t.rows, true);
    tables.tTriple.title = 'สรุป 3 ยอด';
    return '<div class="tri-wrap"><div class="tri-head">สรุป 3 ยอด อำเภอแม่สะเรียง <small>' + esc(rangeText()) + ' · หน่วย: คน</small></div>' + box + cmp + block + '</div>';
  }
  function title(t) {
    var tab = TABS.filter(function (x) { return x[0] === tabId(); })[0];
    return '<h2 class="section-title"><span class="title-ico"><i class="fa-solid ' + tab[2] + '"></i></span>' + esc(t) + '<small>' + esc(rangeText() + ' · ' + measureText()) + '</small></h2>' + (tabId() === 'onepage' || tabId() === 'perf' ? '' : tripleBand());
  }
  function method() {
    return '<p class="method">เฉลี่ยต่ออำเภอ: จังหวัด ÷ ' + n0(MD.provDistricts) + ', เขต 1 ÷ ' + n0(MD.regionDistricts) + ' · เป็นจำนวนคน ไม่ใช่ความครอบคลุมประชากร</p>';
  }
  function indicators() {
    var out = {};
    D.indicators(MD, flt()).forEach(function (r) { out[r.key] = r; });
    return out;
  }

  function matrix(rows) {
    var cols = [T('ตัวชี้วัด'), T('หน่วย'), N(BASE_LABEL), N(PROV_LABEL), N('ต่างจากฐาน'), N('ดัชนี (ฐาน=100)'), N(REG_LABEL), N('ต่างจากฐาน'), N('ดัชนี (ฐาน=100)')];
    var data = rows.map(function (r) { return [r.label, r.unit, r.base, r.prov.v, r.prov.diff, r.prov.index, r.reg.v, r.reg.diff, r.reg.index]; });
    tables.tMatrix = { title: 'เทียบค่าเฉลี่ย', cols: cols, rows: data };
    var head = '<tr>' + cols.map(function (c, i) { return '<th class="' + (c.num ? 'num' : '') + (i === 2 ? ' base-col' : '') + '">' + esc(c.t) + '</th>'; }).join('') + '</tr>';
    var body = rows.map(function (r, i) {
      var x = data[i];
      var cells = [esc(r.label), esc(r.unit), fmtRow(r, x[2]), fmtRow(r, x[3]), diffText(r, x[4]), n0(x[5]), fmtRow(r, x[6]), diffText(r, x[7]), n0(x[8])];
      return '<tr>' + cells.map(function (v, k) { return '<td class="' + (cols[k].num ? 'num' : '') + (k === 2 ? ' base-col' : '') + '">' + v + '</td>'; }).join('') + '</tr>';
    }).join('');
    return exportBar('tMatrix', 'ตารางเทียบตัวชี้วัด') + '<div class="table-wrap"><table class="t matrix"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      '<p class="method">ต่างจากฐาน = ค่าเปรียบเทียบ − แม่สะเรียง · ดัชนีแม่สะเรียง = 100</p>';
  }

  /** ประเด็นสำคัญ 4 เรื่อง: reg ผลงานลงทะเบียน, unit หน่วยบริการ, age กลุ่มอายุ, trend แนวโน้ม แต่ละข้อเป็น [หัวข้อ, ข้อความ] */
  function keyPoints() {
    var f = flt(), m = C.metrics(MD.base, DS, f), ranks = D.districtRank(MD, f), me = ranks.filter(function (x) { return x.e.district === D.NAME; })[0];
    var units = D.facilities(MD, f), by = function (s) { return units.filter(function (x) { return x.state === s; }); };
    var has = units.filter(function (x) { return x.m.value > 0; }).sort(function (a, b) { return b.m.value - a.m.value; });
    var reg = 'ก่อนหักยกเลิก ' + n0(m.total) + ' · จริง ' + n0(m.active) + ' · ยกเลิก ' + n0(m.cancelled) + ' คน (' + p1(m.cancelRate) + ') · อันดับ ' + (me && me.rank ? me.rank : 'N/A') + ' จาก ' + ranks.length + ' อำเภอ';
    var side = function (x) { return x.u.name + ' ' + n0(x.m.value) + ' คน'; };
    var unit = 'ยังไม่มีหน่วยที่มียอด';
    if (has.length) {
      var low = has[has.length - 1], ties = has.filter(function (x) { return x.m.value === low.m.value; }).length;
      unit = 'สูงสุด ' + side(has[0]) + ' (' + p1(has[0].share) + ')' + (has.length > 1 ? ' · ต่ำสุดที่มียอด ' + (ties > 1 ? n0(ties) + ' แห่ง แห่งละ ' + n0(low.m.value) + ' คน' : side(low)) : '');
    }
    unit += ' · ยังไม่มียอด ' + n0(by('zero').length) + ' แห่ง · ไม่มีข้อมูล ' + n0(by('nodata').length) + ' แห่ง';
    var age = D.isFull(DS, f) ? D.ageParts(MD.base, S.status) : null, ageText = 'ต้นทางไม่มีอายุแยกรายวัน ดูได้เมื่อเลือกทั้งช่วง';
    if (age && C.sum(age.count) > 0) {
      var order = C.AGES.map(function (_, i) { return i; }).sort(function (x, y) { return age.count[y] - age.count[x]; });
      var one = function (i) { return C.AGES[i] + ' ปี ' + n0(age.count[i]) + ' คน (' + p1(age.share[i]) + ')'; };
      ageText = 'มากที่สุด ' + one(order[0]) + ' รองลงมา ' + one(order[1]) + ' · น้อยที่สุด ' + one(order[order.length - 1]);
    } else if (age) ageText = 'ไม่มียอด';
    var w = D.week(MD.base, DS, f), trend = 'ข้อมูลยังไม่พอเทียบ 7 วัน';
    if (w.last !== null && w.prev !== null) {
      var d = w.last - w.prev;
      trend = '7 วันเต็มล่าสุด ' + n0(w.last) + ' คน เทียบ 7 วันก่อนหน้า ' + n0(w.prev) + ' คน (' + (d === 0 ? 'เท่าเดิม' : (d > 0 ? 'เพิ่มขึ้น ' : 'ลดลง ') + n0(Math.abs(d)) + ' คน') + ')';
    }
    var days = D.daily(MD.base, S.status), top = -1;
    if (days) for (var i = f.i0; i <= f.i1; i++) if (days[i] > 0 && (top < 0 || days[i] > days[top])) top = i;
    if (top >= 0) trend += ' · วันสูงสุด ' + D.dateShort(DS.dates[top]) + ' ' + n0(days[top]) + ' คน';
    var v = indicators().value;
    var cmp = 'แม่สะเรียง ' + num(v.base) + ' คน · เฉลี่ยต่ออำเภอ จ.แม่ฮ่องสอน ' + num(v.prov.v) + ' (' + phrase(v.base, v.prov.v, 'คน') + ') · เฉลี่ยต่ออำเภอ เขต 1 ' + num(v.reg.v) + ' (' + phrase(v.base, v.reg.v, 'คน') + ')';
    return { cmp: ['เปรียบเทียบ', cmp], reg: ['ผลงานรวม', reg], unit: ['หน่วยบริการ', unit], age: ['กลุ่มอายุ', ageText], trend: ['แนวโน้ม', trend] };
  }
  /** กล่องประเด็นสำคัญ: รับรายการ [หัวข้อ, ข้อความ] */
  function keyBox(items) {
    items = items.filter(function (x) { return x && x[1]; });
    return items.length ? '<div class="chart-analysis key-points"><h5><i class="fa-solid fa-magnifying-glass-chart"></i> ประเด็นสำคัญ</h5><ul class="insight-list">' + items.map(function (x) { return '<li><b>' + esc(x[0]) + '</b> ' + esc(x[1]) + '</li>'; }).join('') + '</ul></div>' : '';
  }

  /** เปรียบเทียบภาพรวม: อำเภอแม่สะเรียง กับค่าเฉลี่ยต่ออำเภอของจังหวัดและเขต 1 (ตามช่วงวันที่ ครบ 3 ยอด) */
  function overviewCompare() {
    var list = [['อำเภอแม่สะเรียง', MD.base, COLOR.base], ['เฉลี่ยต่ออำเภอ จ.แม่ฮ่องสอน', MD.provAvg, COLOR.prov], ['เฉลี่ยต่ออำเภอ เขตสุขภาพที่ 1', MD.regAvg, COLOR.reg]]
      .map(function (x) { return { name: x[0], color: x[2], m: C.metrics(x[1], DS, flt()) }; });
    var mine = list[0].m.total, max = Math.max.apply(null, list.map(function (x) { return x.m.total || 0; }).concat([1]));
    var rows = list.map(function (x, i) {
      var m = x.m;
      return '<div class="avg-row' + (i ? '' : ' base') + '" style="--ac:' + x.color + '"><div class="avg-name">' + esc(x.name) + '</div>' +
        '<div class="avg-bar"><span><i style="width:' + (m.total ? m.total / max * 100 : 0) + '%"></i></span><b>' + num(m.total) + '</b></div>' +
        '<div class="avg-sub">จริง ' + num(m.active) + ' · ยกเลิก ' + num(m.cancelled) + ' (' + p1(m.cancelRate) + ')' + (i ? ' · <em>แม่สะเรียง' + esc(phrase(mine, m.total, 'คน')) + '</em>' : '') + '</div></div>';
    }).join('');
    var data = dataBlock('tAvg', [T('พื้นที่'), N(TRI[0]), N(TRI[1]), N(TRI[2]), N('ร้อยละยกเลิก', p1), N('ค่าเฉลี่ย − แม่สะเรียง (ก่อนหัก)', signed)],
      list.map(function (x, i) { return [x.name, x.m.total, x.m.active, x.m.cancelled, x.m.cancelRate, !i || x.m.total === null || mine === null ? null : x.m.total - mine]; }), true);
    var note = '<p class="method">ตัวเลขแท่ง = ' + TRI[0] + ' (คน) · ค่าเฉลี่ยคิดต่ออำเภอ: จังหวัด = ยอดจังหวัด ÷ ' + n0(MD.provDistricts) + ' อำเภอ, เขต 1 = ยอดเขต ÷ ' + n0(MD.regionDistricts) + ' อำเภอ</p>';
    return '<div class="main-grid avg-grid">' + card('blue', 'col-12', 'เปรียบเทียบภาพรวม: อำเภอ กับค่าเฉลี่ยจังหวัดและเขต', rangeText(), rows + note + data) + '</div>';
  }

  // ------------------------------------------------------------ Monitor ผลการดำเนินงาน (ปฏิทินรายวันเต็มแท็บ)
  function renderPerf() {
    var p = period(), idx = daysOf(isYear(p) ? p.slice(0, 4) : p), f = { i0: idx[0], i1: idx[idx.length - 1], status: 'active', age: -1, gender: '' };
    var list = MD.units.map(function (u) { return { u: u, v: C.value(u, DS, f) }; })
      .sort(function (a, b) { return (b.v === null ? -1 : b.v) - (a.v === null ? -1 : a.v); });
    var cols = heatColumns(p), d = heatData(list, cols), sum = C.metrics(MD.base, DS, f), label = periodText(p), unit = isYear(p) ? 'ทั้งปี' : 'ทั้งเดือน';
    tables.tHeat = { title: 'ปฏิทิน ' + label, period: isYear(p) ? ['ปี', String(beYear(p))] : ['เดือน', label], measure: 'ลงทะเบียนจริง (หักยกเลิกแล้ว)',
      cols: [T('หน่วยบริการ'), N('รวมจริง' + unit)].concat(cols.map(function (c) { return N(c.short || c.label); })),
      rows: d.rows.map(function (r) { return [r.name, r.total].concat(r.values); }).concat([[d.label, d.total].concat(d.day)]) };
    // ตัวเลือกปี/เดือนอยู่ซ้ายบนของการ์ด บรรทัดเดียวกับปุ่มส่งออก
    var bar = exportBar('tHeat', '').replace(/<b style="margin-right:auto">.*?<\/b>/, periodPicker(p));
    var sub = (isYear(p) ? label : 'เดือน' + label) + ' · ตัวเลขในปฏิทินคือยอดลงทะเบียนจริง ไม่รวมยกเลิก · จริง ' + n0(sum.active) + ' คน (ก่อนหักยกเลิก ' + n0(sum.total) + ' · ยกเลิก ' + n0(sum.cancelled) + ')';
    return '<div class="main-grid">' +
      card('blue', 'col-12', 'ปฏิทินการลงทะเบียนจริง' + (isYear(p) ? 'รายเดือน' : 'รายวัน') + ' อำเภอแม่สะเรียง', sub, bar + heat(list, p)) +
      logCard() + '</div>';
  }
  /** ตารางข้อมูลแยกรายวันของทุกหน่วย มีช่วงวันที่และจำนวนแถวต่อหน้าของตัวเอง (ไม่ผูกกับเดือนของปฏิทิน) */
  var PAGE_SIZES = [10, 25, 50, 100, 0]; // 0 = ทั้งหมด
  function logRange() {
    var a = DS.dates.indexOf(view.from), b = DS.dates.indexOf(view.to);
    return [a < 0 ? 0 : a, b < 0 ? DS.dates.length - 1 : b];
  }
  var SCOPES = [['page', 'เฉพาะหน้าที่แสดง'], ['range', 'ทุกหน้าในช่วงวันที่ที่เลือก'], ['all', 'ข้อมูลทั้งหมดทุกวัน']];
  /** แถวรายวันของทุกหน่วยในช่วง i0..i1 (วันล่าสุดก่อน) พร้อมยอดรวม [ก่อนหักยกเลิก, ยกเลิก, จริง]; หน่วยที่ไม่มีข้อมูลเป็น N/A */
  function logData(i0, i1) {
    var rows = [], sum = [0, 0, 0], units = MD.units.slice().sort(function (a, b) { return a.code < b.code ? -1 : 1; });
    for (var i = i1; i >= i0; i--) units.forEach(function (u) {
      var has = u.in_source && u.d, total = has ? u.d[i] : null, cancel = has && u.dc ? u.dc[i] : null, active = cancel === null ? null : total - cancel;
      if (has) { sum[0] += total; sum[1] += cancel || 0; sum[2] += active || 0; }
      rows.push([DS.dates[i], u.code, u.name, total, active, cancel]);
    });
    return { rows: rows, sum: sum, period: D.dateFull(DS.dates[i0]) + ' – ' + D.dateFull(DS.dates[i1]) };
  }
  function logCard() {
    var r = logRange(), data = logData(r[0], r[1]), rows = data.rows, sum = data.sum;
    var size = view.size || rows.length || 1, pages = Math.max(1, Math.ceil(rows.length / size));
    view.pg = Math.min(Math.max(1, view.pg), pages);
    var start = (view.pg - 1) * size, period = data.period;
    var cols = [{ t: 'วันที่', f: function (v) { return esc(D.dateShort(v)); } }, T('HCODE'), T('หน่วยบริการ'), N(TRI[0]), N(TRI[1]), N(TRI[2])];
    // ไฟล์ส่งออกตามที่เลือก: หน้าที่แสดง ทุกหน้าในช่วง หรือทุกวันที่มีข้อมูล (เรียงแบบเดียวกับตารางบนจอ)
    var full = view.scope === 'all' ? logData(0, DS.dates.length - 1) : null;
    if (full) table('tLog', 'ข้อมูลแยกรายวัน', cols, full.rows);
    var allRows = full ? tables.tLog.rows : null;
    var body = table('tLog', 'ข้อมูลแยกรายวัน', cols, rows, { page: { start: start, size: size } });
    if (full) tables.tLog.rows = allRows;
    else if (view.scope === 'page') tables.tLog.rows = tables.tLog.rows.slice(start, start + size);
    tables.tLog.period = ['ช่วงวันที่ของตาราง', full ? full.period : period + (view.scope === 'page' ? ' (หน้า ' + view.pg + ' จาก ' + pages + ')' : '')];
    var scope = '<span class="month-pick"><label for="vScope">ข้อมูลที่ส่งออก</label><select id="vScope">' + SCOPES.map(function (x) { return opt(x[0], x[1], view.scope === x[0]); }).join('') + '</select></span>';
    body = body.replace(/<b style="margin-right:auto">.*?<\/b>/, scope).replace('<div class="tools no-print">', '<div class="tools no-print" data-tp="1">')
      .replace('คัดลอก</button>', 'คัดลอก</button><button type="button" class="btn btn-soft tp-png" data-logpng="1">PNG</button>');
    tables.tLog.measure = 'ครบ 3 ยอด';
    tables.tLog.skipAll = true; // แท็บข้อมูลและคุณภาพส่งออกชุดเดียวกันอยู่แล้ว
    var days = DS.dates.map(function (d) { return opt(d, D.dateFull(d), false); });
    var pick = function (id, label, k) { return '<select id="' + id + '" aria-label="' + label + '">' + days.map(function (o, i) { return i === k ? o.replace('<option ', '<option selected ') : o; }).join('') + '</select>'; };
    var tools = '<div class="tools log-tools no-print"><span class="flabel">ช่วงวันที่</span><div class="range">' + pick('tFrom', 'ตารางตั้งแต่วันที่', r[0]) + '<span>ถึง</span>' + pick('tTo', 'ตารางถึงวันที่', r[1]) + '</div>' +
      '<label>แสดงต่อหน้า <select id="vSize">' + PAGE_SIZES.map(function (n) { return opt(String(n), n ? n + ' แถว' : 'ทั้งหมด', view.size === n); }).join('') + '</select></label></div>';
    var btn = function (pg, text, off) { return '<button type="button" class="source-btn" data-pg="' + pg + '"' + (off ? ' disabled' : '') + '>' + text + '</button>'; };
    var pager = '<div class="pager no-print"><span>แถว ' + n0(rows.length ? start + 1 : 0) + '–' + n0(Math.min(start + size, rows.length)) + ' จาก ' + n0(rows.length) + '</span>' +
      btn(1, 'หน้าแรก', view.pg === 1) + btn(view.pg - 1, 'ก่อนหน้า', view.pg === 1) + '<b>หน้า ' + view.pg + ' / ' + pages + '</b>' + btn(view.pg + 1, 'ถัดไป', view.pg === pages) + btn(pages, 'หน้าสุดท้าย', view.pg === pages) + '</div>';
    var sub = period + ' · ก่อนหักยกเลิก ' + n0(sum[0]) + ' · จริง ' + n0(sum[2]) + ' · ยกเลิก ' + n0(sum[1]) + ' คน';
    return card('teal', 'col-12', 'ข้อมูลการลงทะเบียนแยกรายวัน อำเภอแม่สะเรียง', sub, tools + body + pager);
  }

  // ------------------------------------------------------------ 1 ภาพรวมกำกับติดตาม
  /** อินโฟกราฟิกสรุปของอำเภอ: ยอดลงทะเบียนจริงสะสมจากข้อมูลที่เผยแพร่ล่าสุด ไม่ขึ้นกับตัวกรอง (ต้นทางไม่มีอายุ/เพศแยกรายวัน) */
  function infoCard() {
    var last = DS.dates.length - 1, at = DS.fetched_at || DS.published_at;
    var minus = function (a, b) { return none(a) || none(b) ? null : a - b; };
    var sumOf = function (e) {
      if (!e || !e.in_source) return { cum: null, day: null, male: null, female: null, other: null };
      var cum = minus(e.total, e.cancelled), male = minus(e.male, e.male_c), female = minus(e.female, e.female_c), d = D.daily(e, 'active');
      return { cum: cum, day: d ? d[last] : null, male: male, female: female, other: none(cum) || none(male) || none(female) ? null : cum - male - female };
    };
    var base = MD.base, t = sumOf(base);
    var rows = MD.units.map(function (u) { return { u: u, x: sumOf(u) }; })
      .sort(function (a, b) { return (none(b.x.cum) ? -1 : b.x.cum) - (none(a.x.cum) ? -1 : a.x.cum) || (a.u.code < b.u.code ? -1 : 1); });
    var other = rows.some(function (r) { return r.x.other > 0; });
    var ages = DS.ages.map(function (label, i) { return { label: label === '60+' ? '60 ปีขึ้นไป' : label + ' ปี', value: base.age && base.age_c ? base.age[i] - base.age_c[i] : null }; });
    var clock = at ? new Date(new Date(at).getTime() + 7 * 3600e3).toISOString().slice(11, 16) + ' น.' : '';
    var isToday = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10) === DS.end;
    var dayName = isToday ? 'ยอดวันนี้' : 'ยอดวันล่าสุดของข้อมูล';
    var span = D.dateFull(DS.dates[0]) + ' – ' + D.dateFull(DS.end);
    var columns = ['สะสม (คน)', (isToday ? 'วันนี้' : 'วันล่าสุด') + ' (คน)', 'ชาย (คน)', 'หญิง (คน)'].concat(other ? ['ไม่ระบุเพศ (คน)'] : []);
    var vals = function (x) { return [x.cum, x.day, x.male, x.female].concat(other ? [x.other] : []); };

    tables.tInfo = { title: 'สรุปรายสถานบริการ', period: ['ช่วงข้อมูลสะสม', span], measure: 'ลงทะเบียนจริง (หักยกเลิกแล้ว)',
      cols: [T('ลำดับ'), T('สถานบริการ')].concat(columns.map(function (c) { return N(c); })),
      rows: rows.map(function (r, i) { return [String(i + 1), r.u.name].concat(vals(r.x)); }).concat([['', 'ยอดรวม'].concat(vals(t))]) };
    var body = window.HCInfographic.render({
      network: 'เครือข่ายบริการสุขภาพอำเภอแม่สะเรียง', title: 'รายงานความก้าวหน้า', subtitle: 'ลงทะเบียนตรวจสุขภาพ', highlight: 'ของขวัญปีใหม่',
      asOf: window.HCInfographic.asOf(at),
      cum: { label: 'ยอดสะสมทั้งหมด', value: t.cum, note: 'ก่อนหักยกเลิก ' + n0(base.total) + ' · ยกเลิก ' + n0(base.cancelled) },
      day: { label: dayName, value: t.day, note: D.dateFull(DS.end) + (DS.partial_date === DS.end && clock ? ' ณ เวลา ' + clock : '') },
      sex: { male: t.male, female: t.female, other: t.other },
      ages: ages,
      table: { title: 'ข้อมูลแยกตามสถานบริการ', columns: columns, rows: rows.map(function (r) { return { name: r.u.name, hospital: r.u.type === 'โรงพยาบาล', cells: vals(r.x) }; }), total: vals(t) },
      refs: ['แหล่งข้อมูลผลงาน: Doctor Assist กระทรวงสาธารณสุข', 'แหล่งข้อมูลประชากรเป้าหมาย: Person HDC. สสจ.มส. พ.ย.2569'],
      foot: ['ตัวเลขทั้งหมดคือยอดลงทะเบียนจริง (หักยกเลิกแล้ว) สะสม ' + span + ' · เพศและช่วงอายุใช้ฐานเดียวกัน · N/A = ไม่มีข้อมูลในต้นทาง']
    });
    var ageRows = ages.map(function (g) { return ['อายุ', g.label, g.value]; }).concat([['เพศ', 'ชาย', t.male], ['เพศ', 'หญิง', t.female]], t.other > 0 ? [['เพศ', 'ไม่ระบุ', t.other]] : []);
    var ageData = dataBlock('tInfoAge', [T('ประเภท'), T('กลุ่ม'), N('ลงทะเบียนจริง (คน)')], ageRows, true);
    tables.tInfoAge.period = tables.tInfo.period; tables.tInfoAge.measure = tables.tInfo.measure; tables.tInfoAge.title = 'สรุปอายุและเพศ';
    var bar = exportBar('tInfo', 'ส่งออกข้อมูลสรุป').replace('<button', '<button type="button" class="source-btn" data-infopng="1"><i class="fa-solid fa-image"></i> บันทึกเป็นรูปภาพ</button><button');
    return '<div class="main-grid ig-grid"><article class="card col-12 ig-card">' + bar + body + '</article></div>' +
      '<div class="main-grid">' + card('teal', 'col-12', 'สรุปอายุและเพศ', 'ลงทะเบียนจริง (หักยกเลิกแล้ว) สะสม ' + span, ageData) + '</div>';
  }
  function renderMonitor() {
    var r = indicators(), ranks = D.districtRank(MD, flt()), me = ranks.filter(function (x) { return x.e.district === D.NAME; })[0];
    var f = D.facilities(MD, flt()), count = function (s) { return f.filter(function (x) { return x.state === s; }).length; };
    var wk = D.week(MD.base, DS, flt());
    var h = infoCard() + title('ภาพรวมกำกับติดตาม อำเภอแม่สะเรียง') + overviewCompare() + '<div class="kpi-grid" id="kpis">' +
      kpi('ลงทะเบียนในช่วงที่เลือก', n0(r.value.base), 'คน · ' + measureText(), 'fa-calendar-days', vs(r.value)) +
      kpi('ลงทะเบียนสะสมถึง ' + D.dateShort(DS.dates[S.i1]), n0(r.cumulative.base), 'คน · ก่อนหักยกเลิก', 'fa-layer-group', vs(r.cumulative)) +
      kpi('7 วันเต็มล่าสุด', n0(r.week.base), 'คน · ถึง ' + D.dateShort(wk.end) + (none(r.weekChange.base) ? '' : ' · ' + sgp(r.weekChange.base) + ' จาก 7 วันก่อน'), 'fa-calendar-week', vs(r.week)) +
      kpi('เฉลี่ยต่อวัน', n1(r.avg.base), 'คน/วัน', 'fa-chart-line', vs(r.avg)) +
      kpi('ร้อยละยกเลิก', p1(r.cancelRate.base), 'ยกเลิก ' + n0(r.cancelled.base) + ' คน', 'fa-user-xmark', vs(r.cancelRate)) +
      kpi('อันดับในจังหวัด', me && me.rank ? me.rank + ' <small>/ ' + ranks.length + ' อำเภอ</small>' : 'N/A', 'เรียงตามจำนวนในช่วงที่เลือก', 'fa-ranking-star') +
      kpi('หน่วยบริการมีการลงทะเบียนใน 7 วัน', n0(count('active')) + ' <small>/ ' + f.length + ' แห่ง</small>', 'ไม่มีใน 7 วันเต็ม ' + count('quiet') + ' · ไม่มียอด ' + count('zero'), 'fa-hospital', vs(r.active7)) +
      kpi('หน่วยบริการไม่มีข้อมูล', n0(count('nodata')) + ' <small>แห่ง</small>', 'ไม่ปรากฏในต้นทาง', 'fa-circle-question') +
      '</div>' + kpiData('tKpiMon') + '<div class="main-grid">';
    var k = keyPoints();
    h += card('blue', 'col-12', 'สรุปสถานการณ์', '', keyBox([k.cmp, k.reg, k.unit, k.age, k.trend]));
    h += card('purple', 'col-6', 'จำนวนเทียบค่าเฉลี่ยต่ออำเภอ', '', chart('cOver', { labels: ['ในช่วงที่เลือก', '7 วันล่าสุด'], datasets: sets3(function (i) { return ['value', 'week'].map(function (k) { return [r[k].base, r[k].prov.v, r[k].reg.v][i]; }); }) }));
    h += card('orange', 'col-6', 'อัตราเทียบค่าเฉลี่ย (%)', '', chart('cRate', { unit: '%', labels: ['ยกเลิก', 'เพศหญิง', 'อายุ 60+', 'หน่วยมีลงทะเบียนใน 7 วัน'], datasets: sets3(function (i) { return ['cancelRate', 'female', 'elder', 'active7'].map(function (k) { return [r[k].base, r[k].prov.v, r[k].reg.v][i]; }); }) }));
    var span = DS.dates.slice(S.i0, S.i1 + 1);
    [['cDayMsr', 'อ.แม่สะเรียง', MD.base], ['cDayProv', 'จ.แม่ฮ่องสอน', MD.E.province]].forEach(function (x) {
      var a = D.daily(x[2], 'active'), c = D.daily(x[2], 'cancelled'), tot = D.daily(x[2], 'total');
      var cut = function (d) { return span.map(function (_, i) { return d ? d[S.i0 + i] : null; }); };
      h += card('blue', 'col-12', x[1] + ': ลงทะเบียนจริงและยกเลิก รายวัน', rangeText(), chart(x[0], { stacked: true, x: 'วันที่', collapsed: true, labels: span.map(function (d) { return D.dateAxis(d); }),
        datasets: [{ label: TRI[1], data: cut(a), color: '#10B981' }, { label: TRI[2], data: cut(c), color: '#EF4444' }],
        tableSets: [{ label: TRI[0], data: cut(tot) }, { label: TRI[1], data: cut(a) }, { label: TRI[2], data: cut(c) }] }));
    });
    var three = function (list, get) { return ['total', 'active', 'cancelled'].map(function (k, i) { return { label: TRI[i], data: list.map(function (x) { return get(x)[k]; }), color: ['#2563EB', '#10B981', '#EF4444'][i] }; }); };
    var byDist = D.districtRank(MD, flt()).map(function (x) { return { name: x.e.district, m: C.metrics(x.e, DS, flt()) }; });
    var byUnit = MD.units.map(function (u) { return { name: u.name, m: C.metrics(u, DS, flt()) }; }).filter(function (x) { return x.m.total > 0; }).sort(function (a, b) { return b.m.total - a.m.total; });
    var mOf = function (x) { return x.m; }, nameOf = function (x) { return x.name; };
    h += card('purple', 'col-6', 'รายอำเภอ จ.แม่ฮ่องสอน: 3 ยอด', rangeText(), chart('cTriDist', { horizontal: true, x: 'อำเภอ', labels: byDist.map(nameOf), datasets: three(byDist, mOf) }));
    h += card('green', 'col-6', 'รายหน่วยบริการ อ.แม่สะเรียง: 3 ยอด (เฉพาะหน่วยที่มียอด)', rangeText(), chart('cTriUnit', { horizontal: true, x: 'หน่วยบริการ', labels: byUnit.map(nameOf), datasets: three(byUnit, mOf) }));
    var t = trendData('cumulative');
    h += card('teal', 'col-12', 'ยอดสะสมในช่วงที่เลือก เทียบค่าเฉลี่ยต่ออำเภอ', '', chart('cCum', { x: 'วันที่', type: 'line', labels: t.labels, datasets: t.datasets }));
    return h + '</div>';
  }
  function sets3(get) {
    return [{ label: BASE_LABEL, data: get(0), color: COLOR.base }, { label: PROV_LABEL, data: get(1), color: COLOR.prov }, { label: REG_LABEL, data: get(2), color: COLOR.reg }];
  }

  // ------------------------------------------------------------ สรุปผู้บริหาร One Page
  var LAYOUTS = [['p169', '16:9'], ['a4l', 'A4 แนวนอน'], ['a4p', 'A4 แนวตั้ง']];
  function renderOnepage() {
    var r = indicators(), f = flt(), full = D.isFull(DS, f);
    var ranks = D.districtRank(MD, f), me = ranks.filter(function (x) { return x.e.district === D.NAME; })[0];
    var units = D.facilities(MD, f), of = function (s) { return units.filter(function (x) { return x.state === s; }); };
    var top = units.filter(function (x) { return x.m.value > 0; }).sort(function (a, b) { return b.m.value - a.m.value; }).slice(0, 6);
    var h = title('สรุปผู้บริหาร One Page') + '<div class="tools no-print" data-tp="1"><label>รูปแบบ <select id="vLayout">' + LAYOUTS.map(function (l) { return opt(l[0], l[1], view.layout === l[0]); }).join('') + '</select></label>' +
      '<button type="button" class="btn btn-soft" data-op="hd"><i class="fa-solid fa-image"></i> PNG Full HD</button><button type="button" class="btn btn-soft" data-op="4k"><i class="fa-solid fa-image"></i> PNG 4K</button>' +
      '<button type="button" class="btn btn-soft" data-op="pdf"><i class="fa-solid fa-file-pdf"></i> PDF</button><button type="button" class="btn btn-soft btn-xlsx" data-op="xlsx"><i class="fa-solid fa-file-excel"></i> Excel</button></div>';
    var mini = function (t, id, cfg) { cfg.mini = true; cfg.height = 100; chart(id, cfg); return '<div class="op-card"><h4>' + esc(t) + '</h4><button type="button" class="source-btn op-png no-print" data-html2canvas-ignore data-png="' + id + '" title="บันทึกกราฟเป็นรูป 16:9">PNG</button><div class="chart-box"><canvas id="' + id + '" role="img" aria-label="' + esc(t) + '"></canvas></div></div>'; };
    var k = function (t, v, lines) { return '<div class="kpi"><div class="kpi-title">' + esc(t) + '</div><div class="kpi-value">' + v + '</div><div class="kpi-unit">' + lines + '</div></div>'; };
    var cmpLine = function (row) { return 'จังหวัด ' + fmtRow(row, row.prov.v) + ' · เขต ' + fmtRow(row, row.reg.v); };
    var mine = C.metrics(MD.base, DS, f), prov = C.metrics(MD.E.province, DS, f), avg = C.metrics(MD.provAvg, DS, f), reg = C.metrics(MD.regAvg, DS, f);
    var triRow = function (key) { return { unit: 'คน', base: mine[key], prov: { v: avg[key] }, reg: { v: reg[key] } }; };
    var triLine = function (total, key) { return 'เฉลี่ย/อำเภอ ' + fmtRow(triRow(key), avg[key]) + ' · เขต ' + fmtRow(triRow(key), reg[key]) + '<br>ทั้งจังหวัด ' + n0(total); };
    var head = '<tr><th>ตัวชี้วัด</th><th>แม่สะเรียง</th><th>เฉลี่ยจังหวัด</th><th>เฉลี่ยเขต 1</th></tr>';
    var body = [['ก่อนหักยกเลิก', triRow('total')], ['ลงทะเบียนจริง', triRow('active')], ['ยกเลิก', triRow('cancelled')], ['7 วันล่าสุด', r.week], ['เฉลี่ยต่อวัน', r.avg], ['ร้อยละยกเลิก', r.cancelRate], ['% เปลี่ยน 7 วัน', r.weekChange], ['สัดส่วนเพศหญิง', r.female], ['สัดส่วนอายุ 60+', r.elder]].map(function (x) {
      return '<tr><td>' + esc(x[0]) + '</td><td class="base-col">' + fmtRow(x[1], x[1].base) + '</td><td>' + fmtRow(x[1], x[1].prov.v) + '</td><td>' + fmtRow(x[1], x[1].reg.v) + '</td></tr>';
    }).join('');
    var t = trendData('cumulative');
    var age = [MD.base, MD.provAvg, MD.regAvg].map(function (e) { return full ? D.ageParts(e, S.status) : null; });
    var kp = keyPoints();
    var txt = [kp.reg, kp.unit, kp.age, kp.trend];
    h += '<div class="op-stage"><div class="onepage ' + (view.layout === 'p169' ? '' : view.layout) + '" id="onepage">' +
      '<div class="op-h"><div><b>Dashboard กำกับติดตาม HEALTH CHECKUP 2570 อำเภอแม่สะเรียง</b><br>สรุปผู้บริหาร · ' + esc(measureText()) + ' · ฐานเปรียบเทียบ: อำเภอแม่สะเรียง</div><div>ข้อมูล ' + esc(rangeText()) + '<br>อัปเดตล่าสุด ' + esc(updatedAt()) + (DS.partial_date && S.i1 === DS.dates.length - 1 ? '<br>ข้อมูลล่าสุด ' + esc(asAt()) : '') + '</div></div>' +
      '<div class="op-kpis">' +
      k(TRI[0], n0(mine.total), triLine(prov.total, 'total')) +
      k(TRI[1], n0(mine.active), triLine(prov.active, 'active')) +
      k(TRI[2], n0(mine.cancelled) + ' <small>' + p1(mine.cancelRate) + '</small>', triLine(prov.cancelled, 'cancelled') + ' (' + p1(prov.cancelRate) + ')') +
      k('7 วันเต็มล่าสุด', n0(r.week.base), cmpLine(r.week)) +
      k('อันดับในจังหวัด', (me && me.rank ? me.rank : 'N/A') + ' <small>/ ' + ranks.length + '</small>', 'เรียงตามจำนวน') +
      k('หน่วยมีลงทะเบียนใน 7 วัน', of('active').length + ' <small>/ ' + units.length + '</small>', 'จังหวัด ' + p1(r.active7.prov.v)) +
      '</div><div class="op-grid">' +
      '<div class="op-card"><h4>เทียบค่าเฉลี่ยต่ออำเภอ</h4><table class="op-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      mini('7 อำเภอ: จริง + ยกเลิก = ก่อนหัก', 'oD', { horizontal: true, stacked: true, x: 'อำเภอ', labels: ranks.map(function (x) { return x.e.district; }), datasets: [{ label: TRI[1], data: ranks.map(function (x) { return C.metrics(x.e, DS, f).active; }), color: '#10B981' }, { label: TRI[2], data: ranks.map(function (x) { return C.metrics(x.e, DS, f).cancelled; }), color: '#EF4444' }],
        tableSets: ['total', 'active', 'cancelled'].map(function (key, i) { return { label: TRI[i], data: ranks.map(function (x) { return C.metrics(x.e, DS, f)[key]; }) }; }) }) +
      mini('ยอดสะสมเทียบค่าเฉลี่ยต่ออำเภอ', 'oT', { type: 'line', labels: t.labels, datasets: t.datasets }) +
      mini('หน่วยบริการ 6 อันดับแรก', 'oU', { horizontal: true, labels: top.map(function (x) { return x.u.name; }), datasets: [{ label: 'คน', data: top.map(function (x) { return x.m.value; }), color: COLOR.base }] }) +
      (age[0] ? mini('สัดส่วนกลุ่มอายุ (%)', 'oA', { unit: '%', labels: C.AGES, datasets: sets3(function (i) { return C.AGES.map(function (_, a) { return age[i] ? age[i].share[a] : null; }); }) }) : '<div class="op-card"><h4>สัดส่วนกลุ่มอายุ</h4><p class="method">ต้นทางไม่มีข้อมูลอายุแยกรายวัน จึงแสดงเฉพาะทั้งช่วงข้อมูล</p></div>') +
      '<div class="op-card"><h4>ประเด็นสำคัญ</h4><ul>' + txt.map(function (x) { return '<li><b>' + esc(x[0]) + '</b> ' + esc(x[1]) + '</li>'; }).join('') + '</ul></div></div>' +
      '<div class="op-f"><div>แหล่งข้อมูลผลงาน: Doctor Assist กระทรวงสาธารณสุข</div><div>แหล่งข้อมูลประชากรเป้าหมาย: Person HDC. สสจ.มส. พ.ย.2569</div><div>เฉลี่ยต่ออำเภอ: จังหวัด ÷ ' + n0(MD.provDistricts) + ', เขต ÷ ' + n0(MD.regionDistricts) + '</div><div>พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง</div></div></div></div>';
    var names = { tTriple: 'สรุป 3 ยอด อำเภอและจังหวัด', oD: '7 อำเภอในจังหวัดแม่ฮ่องสอน', oT: 'ยอดสะสมเทียบค่าเฉลี่ยต่ออำเภอ', oU: 'หน่วยบริการ 6 อันดับแรก', oA: 'สัดส่วนกลุ่มอายุ (%)' };
    var block = function (id, title, cols, rows, shut) { var out = '<h4 class="data-h">' + esc(title) + '</h4>' + dataBlock(id, cols, rows, shut); tables[id].title = title; return out; };
    var cmpRows = D.indicators(MD, f).map(function (x) { return [x.label, x.unit, x.base, x.prov.v, x.reg.v]; });
    var body2 = block('tOpCmp', 'ตัวเลขสรุปและค่าเฉลี่ยเปรียบเทียบ', [T('ตัวชี้วัด'), T('หน่วย'), N(BASE_LABEL), N(PROV_LABEL), N(REG_LABEL)], cmpRows);
    var tri = tripleTable();
    body2 += block('tTriple', names.tTriple, tri.cols, tri.rows);
    Object.keys(names).forEach(function (id) { if (id !== 'tTriple' && tables[id]) body2 += block(id, names[id], tables[id].cols, tables[id].rows, id === 'oT'); });
    var wrap = card('teal', 'col-12', 'ตารางข้อมูลของ One Page', '', body2);
    names.tOpCmp = 'ตัวเลขสรุปเทียบค่าเฉลี่ย';
    Object.keys(names).forEach(function (id) { if (tables[id]) tables[id].title = names[id]; });
    return h + '<div class="main-grid">' + wrap + '</div>';
  }
  function onepageBook() {
    var rows = D.indicators(MD, flt()).map(function (x) { return [x.label, x.unit, x.base, x.prov.v, x.reg.v]; });
    var ranks = D.districtRank(MD, flt()).map(function (x) { return [x.rank, x.e.district, x.v]; });
    var units = D.facilities(MD, flt()).map(function (x) { return [x.u.code, x.u.name, D.STATE_LABEL[x.state], x.m.value, x.week.last, x.m.cancelRate]; });
    var sheet = function (name, cols, data) { return { name: name, rows: cells({ cols: cols.map(T), rows: data }) }; };
    writeBook([sheet('สรุปเทียบค่าเฉลี่ย', ['ตัวชี้วัด', 'หน่วย', BASE_LABEL, PROV_LABEL, REG_LABEL], rows), sheet('อำเภอ', ['อันดับ', 'อำเภอ', 'คน'], ranks), sheet('หน่วยบริการ', ['รหัส', 'หน่วยบริการ', 'สถานะติดตาม', 'ช่วงที่เลือก', '7 วันล่าสุด', '% ยกเลิก'], units)]
      .concat(['tTriple', 'oD', 'oT', 'oU', 'oA'].filter(function (id) { return tables[id]; }).map(function (id) { return { name: tables[id].title, rows: cells(tables[id]) }; })), 'maesariang-onepage.xlsx');
  }
  function exportOnepage(kind) {
    if (kind === 'xlsx') return onepageBook();
    var el = $('onepage');
    if (!window.html2canvas || (kind === 'pdf' && !window.jspdf)) { alert('โหลดส่วนส่งออกภาพไม่ได้'); return; }
    var target = { hd: 1920, '4k': 3840, pdf: 2400 }[kind], layout = view.layout;
    window.html2canvas(el, { scale: target / el.offsetWidth, backgroundColor: '#F0F4F8', windowWidth: 1600 }).then(function (cv) {
      if (kind === 'pdf') {
        var land = layout !== 'a4p', w = land ? 297 : 210, ph = land ? 210 : 297;
        var pdf = new window.jspdf.jsPDF({ orientation: land ? 'l' : 'p', unit: 'mm', format: 'a4' });
        var r = Math.min(w / cv.width, ph / cv.height);
        pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', (w - cv.width * r) / 2, (ph - cv.height * r) / 2, cv.width * r, cv.height * r);
        pdf.save('maesariang-onepage.pdf');
        return;
      }
      var out = frame169(cv, target, '#F0F4F8', 0); // ทุกรูปแบบได้ภาพ 16:9
      save(out.toDataURL('image/png'), 'maesariang-onepage-' + out.width + 'x' + out.height + '.png');
    });
  }

  // ------------------------------------------------------------ 2 เทียบจังหวัดและเขต
  function renderCompare() {
    var rows = D.indicators(MD, flt()), ranks = D.districtRank(MD, flt()), prov = D.provinceRank(MD, flt());
    var has = ranks.filter(function (x) { return x.v !== null; });
    var avgProv = C.value(MD.provAvg, DS, flt()), avgReg = C.value(MD.regAvg, DS, flt()), mine = C.value(MD.base, DS, flt());
    var h = title('เทียบแม่สะเรียงกับจังหวัดแม่ฮ่องสอนและเขตสุขภาพที่ 1') + '<div class="main-grid">';
    var kc = keyPoints();
    h += card('blue', 'col-12', 'ตัวชี้วัดทั้งหมด โดยใช้แม่สะเรียงเป็นฐาน', '', keyBox([kc.cmp, kc.reg]) + matrix(rows) + method());
    var dl = has.map(function (x) { return { name: x.e.district, v: x.v, c: x.e.district === D.NAME ? COLOR.base : COLOR.other }; });
    dl.push({ name: PROV_LABEL, v: avgProv, c: COLOR.prov }, { name: REG_LABEL, v: avgReg, c: COLOR.reg });
    dl.sort(function (a, b) { return (b.v === null ? -1 : b.v) - (a.v === null ? -1 : a.v); });
    h += card('purple', 'col-6', '7 อำเภอของแม่ฮ่องสอน และค่าเฉลี่ยต่ออำเภอ', '', chart('cDist', { horizontal: true, height: 420, labels: dl.map(function (x) { return x.name; }), datasets: [{ label: measureText(), data: dl.map(function (x) { return x.v; }), colors: dl.map(function (x) { return x.c; }) }] }));
    var pl = [{ name: BASE_LABEL, v: mine, c: COLOR.base }].concat(prov.map(function (x) { return { name: 'จ.' + x.p.name, v: x.p.avg, c: x.p.id === 'province' ? COLOR.prov : COLOR.other }; }), [{ name: REG_LABEL, v: avgReg, c: COLOR.reg }]);
    pl.sort(function (a, b) { return (b.v === null ? -1 : b.v) - (a.v === null ? -1 : a.v); });
    h += card('pink', 'col-6', 'ค่าเฉลี่ยต่ออำเภอของจังหวัดในเขต 1 เทียบแม่สะเรียง', '', chart('cProv', { horizontal: true, height: 420, labels: pl.map(function (x) { return x.name; }), datasets: [{ label: 'คนต่ออำเภอ', data: pl.map(function (x) { return x.v; }), colors: pl.map(function (x) { return x.c; }) }] }));
    var dRows = ranks.map(function (x) {
      var m = C.metrics(x.e, DS, flt()), w = D.week(x.e, DS, flt());
      return [x.rank, x.e.district, m.total, m.active, m.cancelled, m.value, x.v === null || mine === null ? null : x.v - mine, C.pct(m.value, mine), w.last, w.change, m.cancelRate];
    });
    h += card('teal', 'col-12', 'ตารางอำเภอ', '', table('tDist', 'อำเภอในจังหวัดแม่ฮ่องสอน', [N('อันดับ', n0), T('อำเภอ'), N(TRI[0]), N(TRI[1]), N(TRI[2]), N('ช่วงที่เลือก'), N('ต่างจากฐาน', signed), N('ดัชนี (ฐาน=100)', n0), N('7 วันล่าสุด'), N('% เปลี่ยน 7 วัน', sgp), N('% ยกเลิก', p1)], dRows,
      { rowClass: function (i) { return ranks[i].e.district === D.NAME ? 'base' : ''; } }));
    var provs = [MD.E.province].concat(MD.E.provinces);
    var pRows = prov.map(function (x) { var m = C.metrics(provs.filter(function (e) { return e.id === x.p.id; })[0], DS, flt()); return [x.rank, x.p.name, x.p.districts, m.total, m.active, m.cancelled, x.p.total, x.p.avg, x.p.avg === null || mine === null ? null : x.p.avg - mine, C.pct(x.p.avg, mine)]; });
    h += card('green', 'col-12', 'ตารางจังหวัดในเขตสุขภาพที่ 1 (เรียงตามค่าเฉลี่ยต่ออำเภอ)', '', table('tProv', 'จังหวัดในเขต 1', [N('อันดับ', n0), T('จังหวัด'), N('อำเภอ', n0), N(TRI[0]), N(TRI[1]), N(TRI[2]), N('ยอดจังหวัด', n0), N('เฉลี่ยต่ออำเภอ', n1), N('ต่างจากฐาน', signed), N('ดัชนี (ฐาน=100)', n0)], pRows,
      { rowClass: function (i) { return prov[i].p.id === 'province' ? 'base' : ''; } }));
    return h + '</div>';
  }

  // ------------------------------------------------------------ 3 แนวโน้ม
  var TREND = [['daily', 'รายวัน'], ['cumulative', 'สะสม'], ['ma7', 'ค่าเฉลี่ยเคลื่อนที่ 7 วัน'], ['weekly', 'รายสัปดาห์']];
  function trendData(mode) {
    var s = [MD.base, MD.provAvg, MD.regAvg].map(function (e) { return series(e, DS, flt(), mode); });
    var labels = s[0].map(function (x) { return x.label; });
    var sets = sets3(function (i) { return s[i].map(function (x) { return x.v; }); });
    sets[0].thick = true; sets[2].dash = [6, 4];
    return { series: s, labels: labels, datasets: sets };
  }
  function renderTrend() {
    var t = trendData(view.trend), name = TREND.filter(function (x) { return x[0] === view.trend; })[0][1];
    var h = title('แนวโน้มการลงทะเบียน') + '<div class="tools no-print"><label>มุมมอง <select id="vTrend">' + TREND.map(function (x) { return opt(x[0], x[1], view.trend === x[0]); }).join('') + '</select></label></div><div class="main-grid">';
    h += card('blue', 'col-12', name + ': แม่สะเรียง เทียบค่าเฉลี่ยต่ออำเภอ', '', chart('cTrend', { noTable: true, type: view.trend === 'weekly' ? 'bar' : 'line', height: 360, labels: t.labels, datasets: t.datasets }) + (DS.partial_date ? '<p class="method">ข้อมูลล่าสุด ' + esc(asAt()) + '</p>' : ''));
    var rows = t.series[0].map(function (x, i) {
      var p = t.series[1][i].v, r = t.series[2][i].v;
      return [D.longYear(x.label), x.v, p, p === null || x.v === null ? null : x.v - p, r, r === null || x.v === null ? null : x.v - r];
    });
    var peak = null;
    rows.forEach(function (r) { if (r[1] !== null && (!peak || r[1] > peak[1])) peak = r; });
    var unit = view.trend === 'weekly' ? 'สัปดาห์' : 'วัน';
    h += card('teal', 'col-12', 'ตาราง' + name, '', table('tTrend', 'แนวโน้ม', [T(unit === 'สัปดาห์' ? 'สัปดาห์' : 'วันที่'), N(BASE_LABEL), N(PROV_LABEL), N('ฐาน − จังหวัด', signed), N(REG_LABEL), N('ฐาน − เขต 1', signed)], rows));
    return h + '</div>' + keyBox([keyPoints().trend, peak ? ['สูงสุด', peak[0] + ' ' + num(peak[1]) + ' คน' + (view.trend === 'cumulative' ? ' (ยอดสะสม)' : '')] : null]);
  }

  // ------------------------------------------------------------ 4 อายุและเพศ
  function renderDemography() {
    var h = title('อายุและเพศ');
    if (!D.isFull(DS, flt())) return h + '<div class="state-box">ต้นทางไม่มีข้อมูลอายุและเพศแยกรายวัน กรุณาเลือกช่วงวันที่ "ทั้งช่วง"</div>';
    var list = [MD.base, MD.provAvg, MD.regAvg];
    var age = list.map(function (e) { return D.ageParts(e, S.status); }), sex = list.map(function (e) { return D.genderParts(e, S.status); });
    if (!age[0] || !sex[0]) return h + '<div class="state-box">ไม่มีข้อมูลอายุ/เพศสำหรับสถานะที่เลือก</div>';
    var pick = function (arr, i, key, k) { return arr[i] ? arr[i][key][k] : null; };
    var SEX = ['ชาย', 'หญิง', 'ไม่ระบุ'];
    h += '<div class="main-grid">';
    h += card('blue', 'col-6', 'สัดส่วนกลุ่มอายุ (%)', '', chart('cAgeS', { unit: '%', height: 340, labels: C.AGES, datasets: sets3(function (i) { return C.AGES.map(function (_, k) { return pick(age, i, 'share', k); }); }) }));
    h += card('teal', 'col-6', 'จำนวนตามกลุ่มอายุ เทียบค่าเฉลี่ยต่ออำเภอ', '', chart('cAgeN', { height: 340, labels: C.AGES, datasets: sets3(function (i) { return C.AGES.map(function (_, k) { return pick(age, i, 'count', k); }); }) }));
    h += card('pink', 'col-6', 'สัดส่วนเพศ (%)', '', chart('cSexS', { unit: '%', labels: SEX, datasets: sets3(function (i) { return SEX.map(function (_, k) { return pick(sex, i, 'share', k); }); }) }));
    h += card('purple', 'col-6', 'จำนวนตามเพศ เทียบค่าเฉลี่ยต่ออำเภอ', '', chart('cSexN', { labels: SEX, datasets: sets3(function (i) { return SEX.map(function (_, k) { return pick(sex, i, 'count', k); }); }) }));
    var cols = [T('กลุ่ม'), N('ฐาน (คน)'), N('ฐาน %', p1), N('เฉลี่ยจังหวัด (คน)'), N('จังหวัด %', p1), N('สัดส่วน ฐาน − จังหวัด (จุด)', signed), N('เฉลี่ยเขต 1 (คน)'), N('เขต %', p1), N('สัดส่วน ฐาน − เขต (จุด)', signed)];
    var row = function (label, arr, k) {
      var s = [0, 1, 2].map(function (i) { return pick(arr, i, 'share', k); });
      return [label, pick(arr, 0, 'count', k), s[0], pick(arr, 1, 'count', k), s[1], s[1] === null ? null : s[0] - s[1], pick(arr, 2, 'count', k), s[2], s[2] === null ? null : s[0] - s[2]];
    };
    var rows = C.AGES.map(function (a, k) { return row('อายุ ' + a + ' ปี', age, k); }).concat(SEX.map(function (n, k) { return row('เพศ' + n, sex, k); }));
    h += card('green', 'col-12', 'ตารางอายุและเพศ', '', table('tDemo', 'อายุและเพศ', cols, rows));
    var unitRows = MD.units.map(function (u) {
      var a = D.ageParts(u, S.status);
      return [u.name].concat(C.AGES.map(function (_, k) { return a ? a.count[k] : null; }), [a ? a.share[6] : null]);
    });
    h += card('orange', 'col-12', 'กลุ่มอายุรายหน่วยบริการ (คน)', '', table('tAgeUnit', 'อายุรายหน่วยบริการ', [T('หน่วยบริการ')].concat(C.AGES.map(function (a) { return N(a + ' ปี'); }), [N('% 60+', p1)]), unitRows));
    var gap = age[1] ? age[0].share[6] - age[1].share[6] : null;
    return h + '</div>' + keyBox([keyPoints().age, gap === null || none(gap) ? null : ['อายุ 60 ปีขึ้นไป', 'แม่สะเรียง ' + p1(age[0].share[6]) + ' · เฉลี่ยจังหวัด ' + p1(age[1].share[6])]]);
  }

  // ------------------------------------------------------------ 5 การยกเลิก
  function renderStatus() {
    var f = flt(), full = D.isFull(DS, f);
    var list = [MD.base, MD.provAvg, MD.regAvg], met = list.map(function (e) { return C.metrics(e, DS, f); });
    var rate = function (e, key, k) { return !e.in_source || !e[key] || !e[key + '_c'] ? null : C.pct(e[key + '_c'][k], e[key][k]); };
    var h = title('การยกเลิกการลงทะเบียน') + '<div class="kpi-grid">' +
      kpi('ร้อยละยกเลิก แม่สะเรียง', p1(met[0].cancelRate), n0(met[0].cancelled) + ' จาก ' + n0(met[0].total) + ' คน', 'fa-user-xmark') +
      kpi('ร้อยละยกเลิก จังหวัด', p1(met[1].cancelRate), 'จังหวัดแม่ฮ่องสอน', 'fa-map') +
      kpi('ร้อยละยกเลิก เขต 1', p1(met[2].cancelRate), 'เขตสุขภาพที่ 1', 'fa-earth-asia') +
      kpi('ลงทะเบียนจริง แม่สะเรียง', n0(met[0].active), 'คน ในช่วงที่เลือก', 'fa-user-check') + '</div>' + kpiData('tKpiStatus') + '<div class="main-grid">';
    var units = MD.units.map(function (u) { var m = C.metrics(u, DS, f); return { u: u, m: m }; });
    var withCancel = units.filter(function (x) { return x.m.cancelled > 0; }).sort(function (a, b) { return b.m.cancelRate - a.m.cancelRate; });
    h += card('pink', 'col-6', 'ร้อยละยกเลิกเทียบค่าเฉลี่ย', '', chart('cC1', { unit: '%', labels: ['แม่สะเรียง', 'จ.แม่ฮ่องสอน', 'เขต 1'], datasets: [{ label: 'ร้อยละยกเลิก', data: met.map(function (m) { return m.cancelRate; }), colors: [COLOR.base, COLOR.prov, COLOR.reg] }] }));
    if (full) {
      h += card('orange', 'col-6', 'ร้อยละยกเลิกตามกลุ่มอายุ', '', chart('cC2', { unit: '%', labels: C.AGES, datasets: sets3(function (i) { return C.AGES.map(function (_, k) { return rate(list[i], 'age', k); }); }) }));
    }
    h += card('purple', 'col-12', 'ลงทะเบียนจริงและยกเลิก รายหน่วยบริการ', '', chart('cC3', { stacked: true, horizontal: true, labels: units.filter(function (x) { return x.m.total > 0; }).map(function (x) { return x.u.name; }), datasets: [
      { label: 'ลงทะเบียนจริง', data: units.filter(function (x) { return x.m.total > 0; }).map(function (x) { return x.m.active; }), color: '#10B981' },
      { label: 'ยกเลิก', data: units.filter(function (x) { return x.m.total > 0; }).map(function (x) { return x.m.cancelled; }), color: '#EF4444' }] }));
    var rows = units.map(function (x) { var d = x.m.cancelRate === null || met[1].cancelRate === null ? null : x.m.cancelRate - met[1].cancelRate; return [x.u.code, x.u.name, x.m.total, x.m.active, x.m.cancelled, x.m.cancelRate, d]; });
    h += card('teal', 'col-12', 'ตารางการยกเลิกรายหน่วยบริการ', '', table('tCancel', 'การยกเลิกรายหน่วยบริการ', [T('รหัส'), T('หน่วยบริการ'), N('ก่อนหักยกเลิก'), N('จริง'), N('ยกเลิก'), N('% ยกเลิก', p1), N('ต่างจากจังหวัด (จุด)', function (v) { return signed(v, n1); })], rows));
    var over = withCancel.filter(function (x) { return x.m.cancelRate > met[1].cancelRate; });
    return h + '</div>' + keyBox([keyPoints().reg,
      ['ยกเลิกเทียบจังหวัด', phrase(met[0].cancelRate, met[1].cancelRate, '%')],
      over.length ? ['หน่วยที่ยกเลิกสูงกว่าจังหวัด', over.map(function (x) { return x.u.name + ' ' + p1(x.m.cancelRate); }).join(', ')] : null]);
  }

  // ------------------------------------------------------------ 6 หน่วยบริการ
  /** ช่วงสีของปฏิทิน: ใช้ช่วงคงที่ เพื่อให้เทียบข้ามวัน ข้ามเดือน และข้ามปีได้ (มุมมองทั้งปีใช้ช่วงของยอดรายเดือน) */
  var HEAT_BINS = [[1, '1–4'], [5, '5–19'], [20, '20–49'], [50, '50–99'], [100, '100 ขึ้นไป']];
  var MONTH_BINS = [[1, '1–19'], [20, '20–49'], [50, '50–99'], [100, '100–499'], [500, '500 ขึ้นไป']];
  function heatLevel(v, bins) { var l = 0; bins.forEach(function (b, i) { if (v >= b[0]) l = i + 1; }); return l; }
  /** ยอดลงทะเบียนจริงของแต่ละหน่วยต่อคอลัมน์ พร้อมยอดรวมรายหน่วยและยอดรวมรายคอลัมน์; ไม่มีข้อมูลไม่นับเป็นศูนย์ */
  function heatData(list, cols) {
    var add = function (a) { return a.length ? C.sum(a) : null; };
    var rows = list.map(function (x) {
      var d = D.daily(x.u, 'active');
      var values = cols.map(function (c) { return d && c.idx.length ? C.sum(c.idx.map(function (i) { return d[i]; })) : null; });
      return { name: x.u.name, values: values, total: d ? add(values.filter(function (v) { return v !== null; })) : null };
    });
    var has = rows.filter(function (r) { return r.total !== null; });
    return {
      rows: rows,
      day: cols.map(function (c, k) { return c.idx.length ? add(has.map(function (r) { return r.values[k]; })) : null; }),
      total: add(has.map(function (r) { return r.total; })),
      label: 'รวมทั้งอำเภอ'
    };
  }
  function heat(list, p) {
    var cols = heatColumns(p), h = heatData(list, cols), bins = isYear(p) ? MONTH_BINS : HEAT_BINS, unit = isYear(p) ? 'ทั้งปี' : 'ทั้งเดือน';
    var sumCell = function (v) { return '<td class="sumcol">' + (v === null ? 'N/A' : n0(v)) + '</td>'; };
    var sumHead = '<th class="sumcol">รวมจริง<small class="th-my">' + unit + '</small></th>';
    var head = '<tr><th class="name">หน่วยบริการ</th>' + sumHead + cols.map(function (c) { return '<th class="d' + (c.weekend ? ' we' : '') + '" title="' + esc(c.label) + '">' + c.big + '<small class="th-my">' + esc(c.small) + (c.partial ? ' *' : '') + '</small></th>'; }).join('') + '</tr>';
    var body = h.rows.map(function (r) {
      return '<tr><th class="name">' + esc(r.name) + '</th>' + sumCell(r.total) + r.values.map(function (v, k) {
        if (v === null) return '<td class="na" title="ไม่มีข้อมูล">–</td>';
        return '<td class="l' + heatLevel(v, bins) + '" title="' + esc(r.name + ' · ' + cols[k].label + ' · ' + n0(v) + ' คน') + '">' + (v > 0 ? n0(v) : '') + '</td>';
      }).join('') + '</tr>';
    }).join('');
    var foot = '<tr class="total"><th class="name">' + h.label + '</th>' + sumCell(h.total) + h.day.map(function (v, k) {
      return '<td title="' + esc(h.label + ' · ' + cols[k].label + (v === null ? ' · ไม่มีข้อมูล' : ' · ' + n0(v) + ' คน')) + '">' + (v === null ? '–' : n0(v)) + '</td>';
    }).join('') + '</tr>';
    var legend = '<div class="heat-legend"><span class="lg-title">ลงทะเบียนจริงต่อ' + (isYear(p) ? 'เดือน' : 'วัน') + ' (คน)</span><span><i class="l0"></i>0</span>' + bins.map(function (b, i) { return '<span><i class="l' + (i + 1) + '"></i>' + b[1] + '</span>'; }).join('') + '<span><i class="na">–</i>ไม่มีข้อมูล</span></div>';
    var partial = cols.some(function (c) { return c.partial; });
    var note = isYear(p) ? 'เดือนที่ไม่มีข้อมูลแสดง – ไม่นับเป็นศูนย์' + (partial ? ' · * เดือนที่รวมข้อมูล ' + asAt() : '')
      : 'หัวตารางสีอ่อน = เสาร์–อาทิตย์' + (partial ? ' · * ข้อมูล ' + asAt() : '') + ' · แสดงเฉพาะวันที่มีข้อมูลในเดือนที่เลือก';
    return legend + '<div class="heat-wrap"><table class="heat"><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + foot + '</tfoot></table></div><p class="method">' + note + '</p>';
  }
  /** PNG ของตารางรายวัน: สร้างตารางชั่วคราวจากแถวชุดเดียวกับไฟล์ส่งออก แล้วให้ table-png.js วาดเป็น 16:9 */
  function logPng(btn) {
    var t = tables.tLog, holder = document.createElement('div');
    holder.hidden = true;
    holder.innerHTML = card('teal', 'col-12', 'ข้อมูลการลงทะเบียนแยกรายวัน อำเภอแม่สะเรียง', t.period[1] + ' · ' + t.measure, table('tLogPng', '', t.cols, t.rows));
    delete tables.tLogPng;
    holder.querySelector('.tools').setAttribute('data-tp', '1');
    $('content').appendChild(holder);
    btn.disabled = true;
    var done = function () { btn.disabled = false; holder.remove(); };
    window.TablePNG.save(holder.querySelector('table'), 'maesariang-log-' + DS.end).then(done, function () { done(); alert('สร้างรูปไม่สำเร็จ'); });
  }
  /** ตัวเลือกเวลา: ปี พ.ศ. แล้วปุ่มเดือน (เดือนที่ไม่มีข้อมูลกดไม่ได้) หรือทั้งปี */
  function periodPicker(p) {
    var y = p.slice(0, 4), has = months();
    var btn = function (value, text, off) { return '<button type="button" class="mbtn" data-ym="' + value + '" aria-pressed="' + (value === p) + '"' + (off ? ' disabled title="ไม่มีข้อมูล"' : '') + '>' + text + '</button>'; };
    return '<span class="month-pick"><label for="vYear">ปี พ.ศ.</label><select id="vYear">' + years().slice().reverse().map(function (x) { return opt(x, String(Number(x) + 543), x === y); }).join('') + '</select>' +
      '<span class="mbtns" role="group" aria-label="เลือกเดือน">' + ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map(function (n) { var k = y + '-' + n; return btn(k, monthShort(k), has.indexOf(k) < 0); }).join('') +
      btn(y + '-all', 'ทั้งปี', false) + '</span></span>';
  }
  function renderFacility() {
    var all = D.facilities(MD, flt()), q = view.search.trim().toLowerCase();
    var types = all.map(function (x) { return x.u.type; }).filter(function (t, i, a) { return a.indexOf(t) === i; });
    var list = all.filter(function (x) { return (!view.type || x.u.type === view.type) && (!view.state || x.state === view.state) && (!q || (x.u.code + ' ' + x.u.name).toLowerCase().indexOf(q) >= 0); })
      .sort(function (a, b) { return (b.m.value === null ? -1 : b.m.value) - (a.m.value === null ? -1 : a.m.value) || (a.u.code < b.u.code ? -1 : 1); });
    var h = title('กำกับติดตามหน่วยบริการ อำเภอแม่สะเรียง') + '<div class="tools no-print"><label>ประเภท <select id="vType">' + opt('', 'ทุกประเภท', !view.type) + types.map(function (t) { return opt(t, t, view.type === t); }).join('') + '</select></label>' +
      '<label>สถานะ <select id="vState">' + opt('', 'ทุกสถานะ', !view.state) + Object.keys(D.STATE_LABEL).map(function (k) { return opt(k, D.STATE_LABEL[k], view.state === k); }).join('') + '</select></label>' +
      '<input id="vSearch" type="search" placeholder="ค้นหาชื่อหรือ HCODE" value="' + esc(view.search) + '"></div><div class="main-grid">';
    var cols = [N('อันดับอำเภอ', n0), N('อันดับจังหวัด', n0), T('รหัส'), T('หน่วยบริการ'), T('สถานะติดตาม'), N('ช่วงที่เลือก'), N(TRI[0]), N(TRI[1]), N(TRI[2]), N('สะสม'), N('% ของอำเภอ', p1), N('7 วันล่าสุด'), N('7 วันก่อนหน้า'), N('% เปลี่ยน', sgp), T('ลงทะเบียนล่าสุด'), N('ห่างวันสิ้นสุด (วัน)', n0), N('ต่างจากเฉลี่ยหน่วยในอำเภอ', signed), N('ต่างจากเฉลี่ยหน่วยในจังหวัด', signed), N('% ยกเลิก', p1)];
    var rows = list.map(function (x) {
      return [x.rank, x.provRank, x.u.code, x.u.name, D.STATE_LABEL[x.state], x.m.value, x.m.total, x.m.active, x.m.cancelled, x.m.cumulative, x.share, x.week.last, x.week.prev, x.week.change, x.lastDate, x.idleDays, x.vsDistrict, x.vsProvince, x.m.cancelRate];
    });
    cols[14].f = function (v) { return v === null ? 'N/A' : esc(D.dateShort(v)); };
    h += card('blue', 'col-12', 'ตารางกำกับติดตาม (คลิกหัวคอลัมน์เพื่อเรียง คลิกชื่อเพื่อดูรายละเอียด)', list.length + ' จาก ' + all.length + ' แห่ง', table('tFac', 'หน่วยบริการ อ.แม่สะเรียง', cols, rows, {
      html: {
        3: function (v, i) { return '<button class="linkish" data-unit="' + list[i].u.id + '">' + esc(v) + '</button>'; },
        4: function (v, i) { return '<span class="state state-' + list[i].state + '">' + esc(v) + '</span>'; }
      }
    }));
    var u = view.unit && MD.E.map[view.unit];
    if (u && u.district === D.NAME) {
      if (!u.in_source) h += card('orange', 'col-12', u.name, '', '<div class="state-box">ไม่มีข้อมูลในต้นทาง</div>');
      else {
        var avgName = 'เฉลี่ยต่อหน่วยในอำเภอ', nSrc = MD.units.filter(function (x) { return x.in_source; }).length;
        var av = D.scale(MD.base, nSrc, 'unitAvg', avgName);
        var s1 = series(u, DS, flt(), 'daily'), s2 = series(av, DS, flt(), 'daily');
        h += card('green', 'col-12', 'แนวโน้มรายวัน: ' + u.name, '', chart('cU1', { x: 'วันที่', type: 'line', labels: s1.map(function (x) { return x.label; }), datasets: [{ label: u.name, data: s1.map(function (x) { return x.v; }), color: COLOR.base, thick: true }, { label: avgName, data: s2.map(function (x) { return x.v; }), color: COLOR.prov, dash: [6, 4] }] }));
        if (D.isFull(DS, flt())) {
          var a = [D.ageParts(u, S.status), D.ageParts(MD.base, S.status), D.ageParts(MD.E.province, S.status)];
          if (a[0]) h += card('orange', 'col-12', 'สัดส่วนกลุ่มอายุ: ' + u.name, '', chart('cU2', { unit: '%', labels: C.AGES, datasets: [u.name, 'อำเภอแม่สะเรียง', 'จังหวัด'].map(function (n, i) { return { label: n, data: a[i].share, color: [COLOR.base, '#94A3B8', COLOR.prov][i] }; }) }));
        }
      }
    }
    var bars = list.filter(function (x) { return x.m.value !== null && x.m.value > 0; });
    h += card('teal', 'col-12', 'ยอดรายหน่วยบริการ', '', chart('cF1', { horizontal: true, labels: bars.map(function (x) { return x.u.name; }), datasets: [{ label: measureText(), data: bars.map(function (x) { return x.m.value; }), color: COLOR.base }] }));
    return h + '</div>' + keyBox([keyPoints().unit]);
  }

  // ------------------------------------------------------------ 7 ข้อมูลและคุณภาพ
  function renderData() {
    var v = C.validate(DS);
    var h = title('ข้อมูลและคุณภาพ') + '<div class="main-grid">';
    var daily = dailyRows();
    h += card('blue', 'col-12', 'ข้อมูลรายวันของหน่วยบริการในอำเภอแม่สะเรียง', '', table('tDaily', 'ข้อมูลรายวัน', [T('รหัส'), T('หน่วยบริการ'), { t: 'วันที่', f: function (v) { return D.dateShort(v); } }, N('ก่อนหักยกเลิก'), N('ลงทะเบียนจริง'), N('ยกเลิก')], daily));
    h += card('green', 'col-12', 'ผลตรวจกระทบยอด (ทั้งจังหวัดและเขต)', v.ok ? 'ผ่านการตรวจ' : 'พบข้อผิดพลาด', table('tCheck', 'กระทบยอด', [T('รายการตรวจ'), N('ยอดอ้างอิง'), N('ผลบวก'), N('ส่วนต่าง', signed), T('ผล')], v.checks.map(function (c) { return [c.name, c.expected, c.got, c.diff, c.status]; })) + analysis(v.errors.concat(v.warnings)));
    h += card('purple', 'col-6', 'วิธีเปรียบเทียบ', '', '<ul class="def-list"><li>ฐาน = อำเภอแม่สะเรียง</li><li>เฉลี่ยต่ออำเภอ จังหวัด = ยอดจังหวัด ÷ ' + n0(MD.provDistricts) + '</li><li>เฉลี่ยต่ออำเภอ เขต 1 = ยอดเขต ÷ ' + n0(MD.regionDistricts) + ' (' + esc(Object.keys(D.REGION_DISTRICTS).map(function (k) { return k + ' ' + D.REGION_DISTRICTS[k]; }).join(', ')) + ')</li><li>ส่วนต่างจากฐาน = ค่าเปรียบเทียบ − แม่สะเรียง</li><li>ดัชนี = ค่าเปรียบเทียบ ÷ แม่สะเรียง × 100</li><li>7 วันเต็มล่าสุด ไม่รวมวันที่ยังดึงข้อมูลระหว่างวัน</li><li>อำเภอมีขนาดประชากรต่างกัน จำนวนคนจึงไม่ใช่ความครอบคลุม</li></ul>' +
      dataBlock('tRef', [T('จังหวัดในเขต 1'), N('จำนวนอำเภอ (ค่าอ้างอิง)', n0)], Object.keys(D.REGION_DISTRICTS).map(function (k) { return [k, D.REGION_DISTRICTS[k]]; }), true));
    h += card('teal', 'col-6', 'ข้อมูลชุดที่แสดง', '', '<ul class="def-list"><li>ชุดข้อมูล: ' + esc(DS.batch_id) + '</li><li>ช่วงข้อมูล: ' + esc(D.dateFull(DS.start) + ' – ' + D.dateFull(DS.end)) + '</li><li>ดึงจากต้นทาง: ' + esc(D.dateTimeFull(DS.fetched_at)) + '</li><li>เผยแพร่: ' + esc(DS.published_at ? D.dateTimeFull(DS.published_at) : 'N/A') + '</li><li>ใช้ข้อมูลชุดเดียวกับ Dashboard จังหวัด</li></ul>' +
      dataBlock('tBatch', [T('รายการ'), T('ค่า')], [['ชุดข้อมูล', DS.batch_id], ['ช่วงข้อมูล', D.dateFull(DS.start) + ' – ' + D.dateFull(DS.end)], ['ดึงจากต้นทาง', D.dateTimeFull(DS.fetched_at)], ['เผยแพร่', DS.published_at ? D.dateTimeFull(DS.published_at) : 'N/A']], true));
    return h + '</div>';
  }
  function dailyRows() {
    var out = [];
    MD.units.forEach(function (u) { if (u.in_source && u.d) for (var i = S.i0; i <= S.i1; i++) out.push([u.code, u.name, DS.dates[i], u.d[i], u.dc ? u.d[i] - u.dc[i] : null, u.dc ? u.dc[i] : null]); });
    return out;
  }

  // ------------------------------------------------------------ ส่งออก
  /** วางรูปลงกรอบ 16:9 โดยคงสัดส่วนเดิม (ไม่ตัด ไม่ยืด) */
  function frame169(src, w, bg, pad) {
    var h = w * 9 / 16, out = document.createElement('canvas'); out.width = w; out.height = h;
    var g = out.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    var r = Math.min((w - 2 * pad) / src.width, (h - 2 * pad) / src.height);
    g.drawImage(src, (w - src.width * r) / 2, (h - src.height * r) / 2, src.width * r, src.height * r);
    return out;
  }
  /** บันทึกกราฟเป็นรูป 16:9 ด้วยตัววาดกลางใน table-png.js (กราฟย่อของ One Page ใช้ชื่อหัวข้อของช่องนั้น) */
  function chartPng(id, btn) {
    var c = charts[id];
    if (!c) return;
    var mini = c.canvas.closest('.op-card'), head;
    if (mini) { // table-png.js อ่านชื่อจาก .card h3 ตอนเริ่มเรียกเท่านั้น
      head = document.createElement('h3'); head.hidden = true; head.textContent = mini.querySelector('h4').textContent;
      mini.appendChild(head); mini.classList.add('card');
    }
    btn.disabled = true;
    var done = function () { btn.disabled = false; };
    var run = window.TablePNG.saveChart(c.canvas, 'maesariang-' + id);
    if (mini) { mini.classList.remove('card'); head.remove(); }
    run.then(done, function () { done(); alert('สร้างรูปไม่สำเร็จ'); });
  }
  /** เวลาอัปเดตของข้อมูลชุดที่แสดง (ไม่ใช่เวลาที่กดส่งออก) ติดไปกับทุกการส่งออก */
  function updatedAt() { return D.dateTimeFull(DS.fetched_at || DS.published_at); } // เวลาที่ดึงข้อมูล ให้ตรงกับ "ณ เวลา"
  /** ต่อท้ายข้อมูลส่งออกด้วยเวลาอัปเดตล่าสุดและแหล่งข้อมูล (รูปแบบกลางใน table-png.js) */
  function stamped(aoa) { return window.TablePNG.withStamp(aoa); }
  function save(href, name) { var a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  function meta(period, measure) {
    return [['Dashboard กำกับติดตาม HEALTH CHECKUP 2570 อำเภอแม่สะเรียง'], period || ['ช่วงวันที่', rangeText()], ['สถานะ', measure || measureText()], ['ฐานเปรียบเทียบ', 'อำเภอแม่สะเรียง'],
      ['ดึงข้อมูลเมื่อ', D.dateTimeFull(DS.fetched_at)], ['พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง'], []];
  }
  function cells(t) {
    return [t.cols.map(function (c) { return c.t; })].concat(t.rows.map(function (r) {
      return r.map(function (v) { return none(v) ? 'N/A' : typeof v === 'number' ? Math.round(v * 100) / 100 : /^\d{4}-\d{2}-\d{2}$/.test(v) ? D.dateShort(v) : C.safeCell(v); });
    }));
  }
  function writeBook(sheets, file) {
    if (!window.XLSX) { alert('โหลดส่วนส่งออก Excel ไม่ได้'); return; }
    var wb = window.XLSX.utils.book_new(), used = {};
    sheets.forEach(function (s) {
      var base = s.name.replace(/[\\\/\?\*\[\]:]/g, ' '), name = base.slice(0, 31), n = 1;
      while (used[name.toLowerCase()]) name = base.slice(0, 27) + ' (' + (++n) + ')';
      used[name.toLowerCase()] = true;
      var ws = window.XLSX.utils.aoa_to_sheet(stamped(meta(s.period, s.measure).concat(s.rows)));
      ws['!cols'] = (s.rows[0] || []).map(function (h, i) { return { wch: i < 2 ? 34 : 18 }; });
      window.XLSX.utils.book_append_sheet(wb, ws, name);
    });
    window.XLSX.writeFile(wb, file);
  }
  /** วาดทุกแท็บลงตัวแปรชั่วคราว เพื่อรวบรวมตารางครบทุกหมวด */
  function exportAll() {
    var sheets = [], seen = {}, keepTables = tables, keepQueue = queue, keepHash = current;
    var keepView = { type: view.type, state: view.state, search: view.search, trend: view.trend };
    view.type = view.state = view.search = ''; view.trend = 'daily';
    shownTabs().forEach(function (t) {
      tables = {}; queue = []; kpiLog = []; current = t[0]; RENDER[t[0]]();
      Object.keys(tables).forEach(function (id) { if (!seen[id] && !tables[id].skipAll) { seen[id] = 1; sheets.push({ name: tables[id].title, period: tables[id].period, measure: tables[id].measure, rows: cells(tables[id]) }); } });
    });
    tables = keepTables; queue = keepQueue; current = keepHash; Object.assign(view, keepView);
    writeBook(sheets, 'health-checkup-2570-maesariang.xlsx');
  }
  function exportTable(kind, id) {
    var t = tables[id]; if (!t) return;
    var rows = cells(t), name = 'maesariang-' + id;
    if (kind === 'xlsx') writeBook([{ name: t.title, period: t.period, measure: t.measure, rows: rows }], name + '.xlsx');
    else if (kind === 'csv') save(URL.createObjectURL(new Blob(['\ufeff' + stamped(meta(t.period, t.measure).concat(rows)).map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' })), name + '.csv');
    else if (navigator.clipboard) navigator.clipboard.writeText(stamped(rows).map(function (r) { return r.join('\t'); }).join('\n')).then(function () { $('dataState').textContent = 'คัดลอกตารางแล้ว'; });
  }

  // ------------------------------------------------------------ render
  var RENDER = { perf: renderPerf, monitor: renderMonitor, onepage: renderOnepage, compare: renderCompare, trend: renderTrend, demography: renderDemography, status: renderStatus, facility: renderFacility, data: renderData };
  var current = 'perf';
  function shownTabs() { return TABS.filter(function (t) { return !(tabState && tabState.has(t[0])); }); }
  /** แท็บตาม URL ถ้าถูกปิดหรือไม่มี ใช้แท็บแรกที่เปิด (ปิดครบทุกแท็บคืน '') */
  function hashTab() {
    var t = location.hash.replace('#', ''), ids = shownTabs().map(function (x) { return x[0]; });
    if (ids.indexOf(t) >= 0) return t;
    if (RENDER[t] && ids.length) history.replaceState(null, '', location.pathname + location.search + '#' + ids[0]);
    return ids[0] || '';
  }
  function renderNav() {
    var preview = (tabState && tabState.preview) || [];
    $('nav').innerHTML = shownTabs().map(function (t) {
      var off = preview.indexOf(t[0]) >= 0; // ผู้ดูแลเห็นครบ แต่บอกว่าแท็บไหนคนทั่วไปไม่เห็น
      return '<a class="nav-btn' + (t[0] === current ? ' active' : '') + '" href="#' + t[0] + '"' + (t[0] === current ? ' aria-current="page"' : '') + (off ? ' title="ปิดอยู่ คนทั่วไปไม่เห็นแท็บนี้"' : '') + '><i class="fa-solid ' + t[2] + '"></i> ' + esc(t[1]) + (off ? ' <i class="fa-solid fa-eye-slash" aria-label="ปิดอยู่"></i>' : '') + '</a>';
    }).join('');
  }
  function tabId() { return current; }
  function render() {
    if (tabState === undefined) return;
    var y = window.scrollY; current = hashTab();
    Object.keys(charts).forEach(function (k) { charts[k].destroy(); }); charts = {}; queue = []; tables = {}; kpiLog = [];
    $('content').innerHTML = current ? '<section class="section" id="sec-' + current + '">' + RENDER[current]() + '</section>' : '<div class="state-box">ยังไม่มีแท็บที่เปิดให้ดู</div>';
    queue.forEach(function (q) { drawChart(q.id, q.cfg); });
    if (window.HCDatePicker) { window.HCDatePicker.attach('tFrom'); window.HCDatePicker.attach('tTo'); }
    renderNav();
    // แท็บปฏิทินมีตัวเลือกเดือนและช่วงวันที่ของตัวเอง และแสดงยอดจริงเสมอ จึงซ่อนแถบตัวกรองกลาง
    document.querySelector('.filterbar').hidden = current === 'perf' || !current;
    $('exportAllBtn').hidden = !current;
    header();
    window.scrollTo(0, y);
  }
  function header() {
    var v = C.validate(DS), src = MD.units.filter(function (u) { return u.in_source; }).length;
    var rows = [['ข้อมูล ณ วันที่', DS.partial_date ? asAt() : D.dateFull(DS.end)], ['อัปเดตล่าสุด', updatedAt()], current === 'perf' ? [isYear(period()) ? 'ปีที่เลือก' : 'เดือนที่เลือก', isYear(period()) ? String(beYear(period())) : monthText(period())] : ['ช่วงวันที่ที่เลือก', D.dateShort(DS.dates[S.i0]) + ' – ' + D.dateShort(DS.dates[S.i1])], ['ความสมบูรณ์ข้อมูล', (v.ok ? 'ผ่านการตรวจ' : 'พบข้อผิดพลาด') + ' · ' + src + '/' + MD.units.length + ' หน่วยในอำเภอ']];
    window.DATA = { updatedAt: updatedAt() }; // table-png.js อ่านเวลาอัปเดตจากที่นี่
    $('metaBox').innerHTML = rows.map(function (r) { return '<div><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>'; }).join('');
    $('footBatch').textContent = DS.batch_id || '–';
  }
  function start(ds, cached) {
    var keep = S && DS ? { from: DS.dates[S.i0], to: S.i1 === DS.dates.length - 1 ? null : DS.dates[S.i1], all: S.i0 === 0, status: S.status } : null;
    DS = ds; MD = D.model(ds); S = defaults(); stale = !!cached;
    if (keep) { S.status = keep.status; if (!keep.all && ds.dates.indexOf(keep.from) >= 0) S.i0 = ds.dates.indexOf(keep.from); if (keep.to && ds.dates.indexOf(keep.to) >= S.i0) S.i1 = ds.dates.indexOf(keep.to); }
    $('dataState').textContent = cached ? 'แสดงข้อมูลชุดที่เก็บไว้ในเครื่อง' : 'โหลดข้อมูลสำเร็จ';
    var b = [];
    if (cached) b.push('โหลดข้อมูลล่าสุดไม่ได้ จึงแสดงชุดที่เคยโหลดสำเร็จ');
    if (ds.partial_date) b.push('ข้อมูลวันที่ ' + asAt());
    $('banners').innerHTML = b.map(function (t) { return '<div class="banner warn"><i class="fa-solid fa-clock"></i><div>' + esc(t) + '</div></div>'; }).join('');
    syncForm(); render();
  }
  /** ลองแหล่งข้อมูลตามลำดับ (หน้าจังหวัด แล้วสำรอง) */
  function fetchFirst(urls, i) {
    return fetch(urls[i] + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (ds) { var v = C.validate(ds); if (!v.ok) throw new Error(v.errors.join('; ')); return ds; })
      .catch(function (err) { if (i + 1 < urls.length) return fetchFirst(urls, i + 1); throw err; });
  }
  function keepLastGood(ds) { try { localStorage.setItem('hc2570-msr-last-good', JSON.stringify(ds)); } catch (e) { /* ปิด storage */ } }
  var stale = false; // กำลังแสดงชุดที่เก็บไว้ในเครื่อง
  /** ดูข้อมูลกลางเป็นระยะ ถ้าชุดใหม่กว่าจึงวาดใหม่ เวลาอัปเดตล่าสุดเปลี่ยนเองโดยไม่ต้องกดโหลดใหม่ (โหลดไม่ได้ = คงหน้าเดิม) */
  function autoRefresh() {
    if (!DS || document.hidden) return;
    fetchFirst(CFG.dataUrls, 0).then(function (ds) {
      var at = function (d) { return Date.parse(d.published_at || d.fetched_at) || 0; };
      var key = function (d) { return [d.batch_id, d.published_at, d.fetched_at].join('|'); };
      // แหล่งสำรองอาจช้ากว่า จึงไม่เอาชุดที่เก่ากว่ามาทับ
      if (!stale && (key(ds) === key(DS) || at(ds) < at(DS))) return;
      keepLastGood(ds); start(ds, false);
    }).catch(function () { /* รอรอบถัดไป */ });
  }
  function load() {
    $('dataState').textContent = 'กำลังโหลดข้อมูล…';
    fetchFirst(CFG.dataUrls, 0)
      .then(function (ds) {
        keepLastGood(ds);
        start(ds, false);
      })
      .catch(function (err) {
        var c = null;
        try { c = JSON.parse(localStorage.getItem('hc2570-msr-last-good') || 'null'); } catch (e) { c = null; }
        if (c) return start(c, true);
        $('dataState').textContent = 'โหลดข้อมูลไม่สำเร็จ';
        $('content').innerHTML = '<div class="state-box err">ดึงข้อมูลไม่ได้ (' + esc(err.message) + ')</div>';
      });
  }

  function init() {
    if (window.Chart) {
      if (window.ChartDataLabels) window.Chart.register(window.ChartDataLabels);
      window.Chart.defaults.font.family = '"Noto Sans Thai","Segoe UI",Tahoma,sans-serif';
      window.Chart.defaults.color = '#475569';
    }
    [['adminUrl', 'adminLink'], ['provinceUrl', 'provinceLink']].forEach(function (p) { if (CFG[p[0]] && /^https:\/\//.test(CFG[p[0]])) { $(p[1]).href = CFG[p[0]]; $(p[1]).hidden = false; } });
    if (window.HCDatePicker) { window.HCDatePicker.attach('fStart'); window.HCDatePicker.attach('fEnd'); }
    (window.MSTabs || Promise.resolve(null)).catch(function () { return null; }).then(function (t) { tabState = t; if (DS) render(); });
    window.addEventListener('hashchange', function () { if (DS) { render(); window.scrollTo(0, 0); } });
    ['fStart', 'fEnd', 'fStatus'].forEach(function (id) { $(id).addEventListener('change', function () { if (DS) apply(); }); });
    document.querySelector('.quick').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-range]'); if (!b || !DS) return;
      var last = DS.dates.length - 1;
      $('fStart').value = DS.dates[rangeStart(b.dataset.range)]; $('fEnd').value = DS.dates[last];
      apply();
    });
    $('resetBtn').addEventListener('click', function () { if (!DS) return; S = defaults(); view.type = view.state = view.search = view.unit = view.month = view.from = view.to = ''; view.size = 25; view.pg = 1; view.scope = 'range'; $('filterNote').textContent = ''; syncForm(); render(); });
    $('exportAllBtn').addEventListener('click', function () { if (DS && tabState !== undefined) exportAll(); });
    $('printBtn').addEventListener('click', function () { window.print(); });
    $('refreshBtn').addEventListener('click', load);
    setInterval(autoRefresh, 60000);
    document.addEventListener('visibilitychange', autoRefresh);
    var content = $('content');
    content.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-x],[data-sort],[data-unit],[data-png],[data-op],[data-pg],[data-ym],[data-infopng],[data-logpng]');
      if (!t) return;
      var d = t.dataset;
      if (d.op) exportOnepage(d.op);
      else if (d.x) { var p = d.x.split(':'); exportTable(p[0], p[1]); }
      else if (d.logpng) logPng(t);
      else if (d.infopng) window.HCInfographic.savePng('igShot', 'maesariang-summary-' + DS.end + '.png');
      else if (d.ym) { view.month = d.ym; render(); }
      else if (d.pg) { view.pg = Number(d.pg); render(); }
      else if (d.sort) { var s = d.sort.split(':'), cur = sortState[s[0]]; sortState[s[0]] = { c: Number(s[1]), d: cur && cur.c === Number(s[1]) ? -cur.d : 1 }; render(); }
      else if (d.unit) { view.unit = d.unit; render(); var el = $('cU1'); if (el) el.closest('.card').scrollIntoView({ block: 'start' }); }
      else if (d.png) chartPng(d.png, t);
    });
    content.addEventListener('toggle', function (ev) { if (ev.target.matches('details.data')) closed[ev.target.dataset.tid] = !ev.target.open; }, true);
    var timer = null;
    content.addEventListener('input', function (ev) {
      if (ev.target.id !== 'vSearch') return;
      view.search = ev.target.value;
      clearTimeout(timer);
      timer = setTimeout(function () { render(); var s = $('vSearch'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 350);
    });
    content.addEventListener('change', function (ev) {
      var id = ev.target.id, val = ev.target.value;
      if (id === 'tFrom' || id === 'tTo') { // วันเริ่มเกินวันสิ้นสุด ให้อีกช่องขยับตาม
        var r = logRange(), k = DS.dates.indexOf(val);
        if (id === 'tFrom') { view.from = val; view.to = DS.dates[Math.max(k, r[1])]; } else { view.to = val; view.from = DS.dates[Math.min(k, r[0])]; }
        view.pg = 1; render(); return;
      }
      if (id === 'vScope') { view.scope = val; render(); return; }
      if (id === 'vSize') { view.size = Number(val); view.pg = 1; render(); return; }
      if (id === 'vYear') { // ดูทั้งปีอยู่ก็ดูทั้งปีต่อ; ดูรายเดือนอยู่ เลือกเดือนเดิมถ้ามีข้อมูล ไม่มีใช้เดือนล่าสุดของปีนั้น
        var was = period(), inYear = months().filter(function (m) { return m.slice(0, 4) === val; }), same = val + was.slice(4);
        view.month = isYear(was) ? val + '-all' : (inYear.indexOf(same) >= 0 ? same : inYear[inYear.length - 1]);
        render(); return;
      }
      var map = { vLayout: 'layout', vTrend: 'trend', vType: 'type', vState: 'state' };
      if (map[ev.target.id]) { view[map[ev.target.id]] = ev.target.value; render(); }
    });
    load();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else if (window.Chart || document.readyState === 'complete') init(); else window.addEventListener('load', init);
})();
