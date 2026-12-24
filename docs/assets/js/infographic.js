/* อินโฟกราฟิกสรุปการลงทะเบียน: ไฟล์กลางใช้ร่วมกันได้ทุกเว็บ (คู่กับ assets/css/infographic.css)
 *
 * HCInfographic.render(o) คืน HTML; ข้อความทุกค่าถูก escape ให้; ตัวเลข null = N/A
 *   o.id        id ของกรอบ (ใช้ตอนบันทึกรูป) ค่าเริ่มต้น 'igShot'
 *   o.network   บรรทัดหน่วยงาน
 *   o.title, o.subtitle, o.highlight   หัวเรื่อง (highlight เป็นคำสีเหลืองท้าย subtitle)
 *   o.asOf      ข้อความวันเวลาของข้อมูล (ใช้ HCInfographic.asOf(isoDateTime))
 *   o.cum       { label, value, note }
 *   o.day       { label, value, note }
 *   o.sex       { male, female, other }
 *   o.ages      [{ label, value }]  7 กลุ่มตามลำดับอายุ
 *   o.table     { title, columns: ['ชื่อคอลัมน์ตัวเลข', ...], nameColumn, rows: [{ name, hospital, cells: [n, ...] }], total: [n, ...] }
 *               cells จะเป็นตัวเลขหรือข้อความที่จัดรูปแล้ว (เช่น '45.2%')
 *   o.refs      [บรรทัดอ้างอิงแหล่งข้อมูล, ...] แสดงใต้หัวข้อ "อ้างอิง" และติดไปในรูปที่บันทึก
 *   o.foot      [บรรทัดหมายเหตุ, ...]
 * HCInfographic.savePng(id, filename)  ต้องมี html2canvas
 */
(function () {
  'use strict';
  var AGE_ICONS = ['fa-baby', 'fa-child', 'fa-user-graduate', 'fa-user', 'fa-user-tie', 'fa-briefcase', 'fa-person-cane'];
  var MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  var DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { return v === null || v === undefined || v !== v ? 'N/A' : typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : esc(v); }
  function person(v) { return '<b>' + num(v) + '</b><small>คน</small>'; }
  function icon(cls) { return '<i class="fa-solid ' + cls + '" aria-hidden="true"></i>'; }
  /** 'ณ วันพุธที่ 23 ธันวาคม 2569 เวลา 15:00 น.' (เวลาไทย) */
  function asOf(at) {
    var t = at ? new Date(at).getTime() : NaN;
    if (!isFinite(t)) return 'ไม่ทราบเวลาของข้อมูล';
    var d = new Date(t + 7 * 3600000), s = d.toISOString();
    return 'ณ วัน' + DAYS[d.getUTCDay()] + 'ที่ ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + (d.getUTCFullYear() + 543) + ' เวลา ' + s.slice(11, 16) + ' น.';
  }

  function render(o) {
    var note = function (t) { return t ? '<p class="ig-note">' + esc(t) + '</p>' : ''; };
    var box = function (cls, ico, x) { return '<div class="ig-box ' + cls + '">' + icon(ico) + '<div><h4>' + esc(x.label) + '</h4><p class="ig-num">' + person(x.value) + '</p>' + note(x.note) + '</div></div>'; };
    var max = Math.max.apply(null, o.ages.map(function (g) { return g.value || 0; }).concat([0]));
    var ages = o.ages.map(function (g, i) {
      var w = max > 0 && g.value > 0 ? Math.max(3, g.value / max * 100) : 0;
      return '<div class="ig-age' + (max > 0 && g.value === max ? ' top' : '') + '">' + icon(AGE_ICONS[i] || 'fa-user') + '<div><p><span>' + esc(g.label) + '</span>' + person(g.value) + '</p><span class="ig-bar"><span style="width:' + w.toFixed(1) + '%"></span></span></div></div>';
    }).join('');
    var t = o.table;
    var cells = function (list) { return list.map(function (v, i) { return '<td' + (i === 0 ? ' class="strong"' : '') + '>' + num(v) + '</td>'; }).join(''); };
    var table = '<div class="ig-scroll"><table class="ig-table"><thead><tr><th>ลำดับ</th><th>' + esc(t.nameColumn || 'สถานบริการ') + '</th>' + t.columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      t.rows.map(function (r, i) { return '<tr><td>' + (i + 1) + '</td><th scope="row">' + (r.hospital === undefined ? '' : icon(r.hospital ? 'fa-hospital' : 'fa-house-medical') + ' ') + esc(r.name) + '</th>' + cells(r.cells) + '</tr>'; }).join('') +
      '</tbody><tfoot><tr><th colspan="2">ยอดรวม</th>' + cells(t.total) + '</tr></tfoot></table></div>';
    return '<div class="ig" id="' + esc(o.id || 'igShot') + '">' +
      '<header class="ig-head"><p class="ig-net">' + esc(o.network) + '</p><h2>' + esc(o.title) + '<span>' + esc(o.subtitle) + (o.highlight ? ' <em>' + esc(o.highlight) + '</em>' : '') + '</span></h2><p class="ig-date">' + esc(o.asOf) + '</p></header>' +
      '<div class="ig-top">' + box('ig-cum', 'fa-clipboard-check', o.cum) + box('ig-day', 'fa-calendar-day', o.day) +
        '<div class="ig-box ig-sex"><div><h4>จำแนกตามเพศ</h4><div class="ig-pair"><p class="m">' + icon('fa-person') + '<span>ชาย</span>' + person(o.sex.male) + '</p><p class="f">' + icon('fa-person-dress') + '<span>หญิง</span>' + person(o.sex.female) + '</p></div>' + note(o.sex.other > 0 ? 'ไม่ระบุเพศ ' + num(o.sex.other) + ' คน' : '') + '</div></div>' +
      '</div>' +
      '<h3 class="ig-title">ช่วงอายุผู้ลงทะเบียนตรวจสุขภาพ</h3><div class="ig-ages">' + ages + '</div>' +
      '<h3 class="ig-title">' + esc(t.title) + '</h3>' + table +
      (o.refs && o.refs.length ? '<div class="ig-refs"><h4>อ้างอิง</h4>' + o.refs.map(function (r) { return '<p>' + esc(r) + '</p>'; }).join('') + '</div>' : '') +
      '<footer class="ig-foot">' + (o.foot || []).map(esc).join('<br>') + '</footer></div>';
  }
  function savePng(id, filename) {
    var el = document.getElementById(id);
    if (!el || !window.html2canvas) { alert('โหลดส่วนส่งออกภาพไม่ได้'); return; }
    window.html2canvas(el, { scale: 2, backgroundColor: '#FFFFFF', windowWidth: 1280 }).then(function (cv) {
      var a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    });
  }
  window.HCInfographic = { render: render, savePng: savePng, asOf: asOf };
})();
