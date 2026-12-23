// สร้างอัตโนมัติจาก shared/core.js ด้วย tools/sync-core.js — ห้ามแก้ไขโดยตรง
/* แกนคำนวณกลาง HEALTH CHECKUP 2570 — ใช้ร่วมกันทั้งหน้าเว็บ, Google Apps Script และชุดทดสอบ
 * แก้ที่ shared/core.js เท่านั้น แล้วรัน node tools/sync-core.js
 */
var HCCore = (function () {
  'use strict';

  var VERSION = '1.0.0';
  var SOURCE_URL = 'https://doctor-assist.moph.go.th/dashboard/health-check';
  var DISTRICTS = ['เมืองแม่ฮ่องสอน', 'ขุนยวม', 'ปาย', 'แม่สะเรียง', 'แม่ลาน้อย', 'สบเมย', 'ปางมะผ้า'];
  var AGES = ['0-5', '6-12', '13-24', '25-34', '35-44', '45-59', '60+'];
  var THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var STATUS_LABEL = { total: 'ลงทะเบียนก่อนหักยกเลิก', active: 'ลงทะเบียนจริง', cancelled: 'ยกเลิก' };

  // ------------------------------------------------------------ ตัวช่วย
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function count(v, path, errors) {
    var n = Number(v);
    if (v === null || v === undefined || v === '' || !isFinite(n) || n < 0 || Math.floor(n) !== n) {
      errors.push(path + ' ต้องเป็นจำนวนเต็มไม่ติดลบ (พบ ' + String(v) + ')');
      return 0;
    }
    return n;
  }
  function optCount(v, path, errors) { return v === undefined || v === null || v === '' ? null : count(v, path, errors); }
  function sum(list) { var s = 0; for (var i = 0; i < list.length; i++) s += list[i] || 0; return s; }
  function addArr(a, b) { return a.map(function (v, i) { return v + b[i]; }); }
  function pct(a, b) { return isNum(a) && isNum(b) && b !== 0 ? a / b * 100 : null; }
  function compare(value, base) {
    if (!isNum(value) || !isNum(base)) return { diff: null, pctOfBase: null, pctDiff: null };
    return { diff: value - base, pctOfBase: pct(value, base), pctDiff: pct(value - base, base) };
  }
  function addDays(iso, n) {
    var d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function dateList(start, end) {
    var out = [], d = start;
    while (d <= end && out.length < 800) { out.push(d); d = addDays(d, 1); }
    return out;
  }
  function thaiDate(iso, short) {
    if (!iso) return '–';
    var p = iso.slice(0, 10).split('-');
    return Number(p[2]) + ' ' + THAI_MONTHS[Number(p[1]) - 1] + (short ? '' : ' ' + (Number(p[0]) + 543));
  }
  function thaiDateTime(iso) {
    if (!iso) return '–';
    var t = new Date(iso).getTime();
    if (!isFinite(t)) return '–';
    var s = new Date(t + 7 * 3600000).toISOString();
    return thaiDate(s) + ' ' + s.slice(11, 16) + ' น.';
  }
  function bangkokDate(iso) { return new Date(new Date(iso).getTime() + 7 * 3600000).toISOString().slice(0, 10); }
  /** กันสูตรแทรกในไฟล์ส่งออก (Formula Injection) */
  function safeCell(v) {
    return typeof v === 'string' && /^[=+\-@\t\r]/.test(v) && !/^[+\-]?[\d,.]+%?$/.test(v) ? "'" + v : v;
  }

  // ------------------------------------------------------------ แปลงข้อมูลดิบ -> ชุดข้อมูลมาตรฐาน
  function blank(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
  function normEntity(src, dates, errors) {
    var where = src.code || src.name;
    var r = src.registered || {}, g = src.gender || {}, male = g.male || {}, female = g.female || {};
    var e = {
      total: count(r.total, where + ' ยอดลงทะเบียน', errors),
      cancelled: count(r.cancelled, where + ' ยอดยกเลิก', errors),
      male: count(male.count, where + ' เพศชาย', errors), female: count(female.count, where + ' เพศหญิง', errors),
      male_c: optCount(male.cancelled, where + ' ยกเลิกเพศชาย', errors), female_c: optCount(female.cancelled, where + ' ยกเลิกเพศหญิง', errors),
      age: null, age_c: null, d: null, dc: null
    };
    if (src.age_groups && src.age_groups.length) {
      var byLabel = {};
      src.age_groups.forEach(function (a) {
        if (AGES.indexOf(a.label) < 0) errors.push(where + ' พบกลุ่มอายุที่ไม่รู้จัก: ' + a.label + ' (โครงสร้างต้นทางอาจเปลี่ยน)');
        byLabel[a.label] = a;
      });
      e.age = AGES.map(function (l) { return count((byLabel[l] || {}).count, where + ' อายุ ' + l, errors); });
      e.age_c = src.age_groups.every(function (a) { return a.cancelled !== undefined && a.cancelled !== null; }) ? AGES.map(function (l) { return count((byLabel[l] || {}).cancelled, where + ' ยกเลิกอายุ ' + l, errors); }) : null;
    }
    if (src.days) {
      var idx = {};
      dates.forEach(function (d, i) { idx[d] = i; });
      var hasC = src.days.every(function (x) { return x.cancelled !== undefined && x.cancelled !== null; });
      e.d = blank(dates.length); e.dc = hasC ? blank(dates.length) : null;
      src.days.forEach(function (x) {
        var i = idx[x.date];
        if (i === undefined) { errors.push(where + ' วันที่นอกช่วงข้อมูล: ' + x.date); return; }
        e.d[i] = count(x.count, where + ' ' + x.date, errors);
        if (hasC) e.dc[i] = count(x.cancelled, where + ' ยกเลิก ' + x.date, errors);
      });
    }
    return e;
  }

  /**
   * raw (รูปแบบของ tools/collector.js) + ทะเบียนหน่วยบริการ -> { dataset, errors }
   * เก็บเฉพาะยอดรวม ฟิลด์อื่นจากไฟล์นำเข้าถูกทิ้งทั้งหมด
   */
  function normalize(raw, master, batchId) {
    var errors = [];
    if (!raw || raw.format !== 'hc2570-raw' || raw.version !== 1) return { dataset: null, errors: ['ไม่ใช่ไฟล์ข้อมูลของตัวดึงข้อมูล HEALTH CHECKUP 2570'] };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.start || '') || !/^\d{4}-\d{2}-\d{2}$/.test(raw.end || '') || raw.start > raw.end) return { dataset: null, errors: ['ช่วงวันที่ไม่ถูกต้อง'] };
    if (!raw.entities || !raw.entities.length) return { dataset: null, errors: ['ไม่มีข้อมูลในไฟล์'] };
    var dates = dateList(raw.start, raw.end);
    var byCode = {}, region = null, province = null, others = [], seen = {};
    raw.entities.forEach(function (s) {
      var key = s.level + ':' + (s.code || s.name);
      if (seen[key]) { errors.push('ข้อมูลซ้ำ: ' + (s.code || s.name)); return; }
      seen[key] = 1;
      var e = normEntity(s, dates, errors);
      e.name = String(s.name || '');
      if (s.level === 'region') { region = e; e.name = 'เขตสุขภาพที่ 1'; }
      else if (s.level === 'province') { if (s.name === raw.province) province = e; else others.push(e); }
      else if (s.level === 'unit') {
        e.code = String(s.code); e.category = s.category;
        if (!/^\d{5}$/.test(e.code)) errors.push('รหัสหน่วยบริการไม่ถูกต้อง: ' + s.code);
        byCode[e.code] = e;
      }
    });
    if (!province) errors.push('ไม่พบยอดรวมจังหวัด' + raw.province);
    if (errors.length) return { dataset: null, errors: errors };
    province.name = 'จังหวัดแม่ฮ่องสอน';
    others.forEach(function (o) { o.name = 'จังหวัด' + o.name; });

    var units = [], known = {};
    function makeUnit(m, e) {
      var u = { code: m.code, name: m.name, type: m.type, district: m.district, in_source: !!e, note: m.note || '' };
      if (e) ['total', 'cancelled', 'male', 'female', 'male_c', 'female_c', 'age', 'age_c', 'd', 'dc'].forEach(function (k) { u[k] = e[k]; });
      return u;
    }
    (master || []).forEach(function (m) { known[m.code] = 1; units.push(makeUnit(m, byCode[m.code])); });
    Object.keys(byCode).forEach(function (code) {
      if (known[code]) return;
      var e = byCode[code];
      units.push(makeUnit({ code: code, name: e.name, type: e.category === 'hospital' ? 'โรงพยาบาล' : 'รพ.สต.', district: 'ไม่ระบุอำเภอ', note: 'ไม่อยู่ในทะเบียนหน่วยบริการ' }, e));
    });
    units.sort(function (a, b) { return a.code < b.code ? -1 : 1; });
    var fetched = raw.fetched_at || null;
    return {
      errors: [],
      dataset: {
        schema: 1, batch_id: batchId || null, source_url: SOURCE_URL, fetched_at: fetched,
        start: raw.start, end: raw.end, dates: dates,
        partial_date: fetched && bangkokDate(fetched) === raw.end ? raw.end : null,
        ages: AGES.slice(), districts: DISTRICTS.slice(),
        region: region, province: province, provinces: others, units: units
      }
    };
  }

  /**
   * ตาราง Period + Daily ของไฟล์ Excel/CSV (แถวแรกเป็นหัวคอลัมน์) -> raw
   * ไฟล์แบบนี้ไม่มียอดยกเลิกรายวันและยกเลิกรายเพศ/อายุ จึงเก็บเป็นไม่มีข้อมูล
   */
  function fromRows(periodRows, dailyRows, fetchedAt) {
    function objects(rows) {
      var head = (rows[0] || []).map(function (h) { return String(h).replace(/^\ufeff/, '').trim(); });
      return rows.slice(1).filter(function (r) { return r && r[0] !== '' && r[0] !== null && r[0] !== undefined; }).map(function (r) {
        var o = {}; head.forEach(function (h, i) { o[h] = r[i]; }); return o;
      });
    }
    function iso(v) {
      if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
      return String(v).slice(0, 10);
    }
    var period = objects(periodRows), daily = dailyRows ? objects(dailyRows) : [];
    if (!period.length || !('organization' in period[0]) || !('registered' in period[0])) throw new Error('ไม่พบคอลัมน์ organization / registered (ใช้ชีต Period ตามแม่แบบ)');
    var days = {};
    daily.forEach(function (x) {
      var k = x.hcode ? 'h' + x.hcode : x.organization;
      (days[k] = days[k] || []).push({ date: iso(x.registration_date), count: x.daily_registered });
    });
    var levels = { 'เขต': 'region', 'จังหวัด': 'province', 'หน่วยบริการ': 'unit' };
    var entities = period.filter(function (x) { return levels[x.level]; }).map(function (x) {
      var level = levels[x.level], code = level === 'unit' ? String(x.hcode) : '';
      while (code && code.length < 5) code = '0' + code;
      var name = String(x.organization).replace(/^จังหวัด/, '').replace(/ \(\d{5}\)$/, '');
      return {
        level: level, name: name, code: code, category: x.type === 'โรงพยาบาล' ? 'hospital' : 'pcu',
        registered: { total: x.registered, cancelled: x.cancelled },
        gender: { male: { count: x.male }, female: { count: x.female } },
        age_groups: AGES.map(function (a) { return { label: a, count: x[a + ' ปี'] }; }),
        days: days[x.hcode ? 'h' + x.hcode : x.organization] || null
      };
    });
    var start = iso(period[0].period_start), end = iso(period[0].period_end);
    return { format: 'hc2570-raw', version: 1, fetched_at: fetchedAt || end + 'T00:00:00+07:00', start: start, end: end, province: 'แม่ฮ่องสอน', area: '01', entities: entities };
  }

  // ------------------------------------------------------------ ตรวจคุณภาพและกระทบยอด
  function validate(ds) {
    var errors = [], warnings = [], checks = [];
    if (!ds || ds.schema !== 1 || !ds.province || !ds.units || !ds.dates) return { ok: false, errors: ['โครงสร้างชุดข้อมูลไม่ถูกต้อง'], warnings: [], checks: [] };
    var src = ds.units.filter(function (u) { return u.in_source; });
    function check(name, expected, got, level) {
      var diff = got - expected;
      var status = diff === 0 ? 'ตรงกัน' : level === 'error' ? 'ไม่ตรง' : 'ต่างเล็กน้อย';
      checks.push({ name: name, expected: expected, got: got, diff: diff, status: status });
      if (diff !== 0) (level === 'error' ? errors : warnings).push(name + ' ต่างกัน ' + diff + ' (ยอดรวม ' + expected + ', ผลบวก ' + got + ')');
    }
    // ยอดของวันที่ยังไม่จบวันเปลี่ยนได้ระหว่างดึง จึงต่างได้เล็กน้อยเป็นคำเตือน
    var live = ds.partial_date ? 'warn' : 'error';
    var p = ds.province;
    if (p.d) {
      var closed = ds.partial_date ? ds.dates.length - 1 : ds.dates.length;
      var bad = [];
      for (var i = 0; i < closed; i++) {
        var s = 0;
        for (var k = 0; k < src.length; k++) s += src[k].d ? src[k].d[i] : 0;
        if (s !== p.d[i]) bad.push(ds.dates[i]);
      }
      check('จำนวนวันที่ยอดรวมหน่วยบริการไม่ตรงกับยอดจังหวัด (เฉพาะวันที่จบแล้ว)', 0, bad.length, 'error');
    } else warnings.push('ไม่มีข้อมูลรายวัน ใช้ตัวกรองวันที่และกราฟแนวโน้มไม่ได้');
    check('ลงทะเบียน: หน่วยบริการรวมเทียบจังหวัด', p.total, sum(src.map(function (u) { return u.total; })), live);
    check('ยกเลิก: หน่วยบริการรวมเทียบจังหวัด', p.cancelled, sum(src.map(function (u) { return u.cancelled; })), live);
    if (p.age) check('กลุ่มอายุรวมเทียบยอดจังหวัด', p.total, sum(p.age), 'error');
    check('เพศ (รวมไม่ระบุ) ไม่เกินยอดจังหวัด', 0, Math.max(0, p.male + p.female - p.total), 'error');
    if (p.d) check('ผลบวกรายวันเทียบยอดสะสมจังหวัด', p.total, sum(p.d), 'error');
    if (ds.region && ds.provinces.length) check('ลงทะเบียน: จังหวัดในเขตรวมเทียบยอดเขต', ds.region.total, p.total + sum(ds.provinces.map(function (x) { return x.total; })), live);
    ds.units.forEach(function (u) {
      if (!u.in_source) { warnings.push('ไม่ปรากฏในต้นทาง (ไม่นับเป็นศูนย์): ' + u.code + ' ' + u.name); return; }
      if (u.cancelled > u.total) errors.push(u.code + ' ยอดยกเลิกมากกว่ายอดลงทะเบียน');
      if (u.male + u.female > u.total) errors.push(u.code + ' ยอดเพศรวมมากกว่ายอดลงทะเบียน');
      if (u.age && sum(u.age) !== u.total) errors.push(u.code + ' กลุ่มอายุรวมไม่เท่ายอดลงทะเบียน');
      if (u.d && sum(u.d) !== u.total) errors.push(u.code + ' ผลบวกรายวันไม่เท่ายอดสะสม');
    });
    return { ok: errors.length === 0, errors: errors, warnings: warnings, checks: checks };
  }

  // ------------------------------------------------------------ หน่วยเปรียบเทียบ (เขต จังหวัด อำเภอ ประเภท หน่วยบริการ)
  var SUM_KEYS = ['total', 'cancelled', 'male', 'female', 'male_c', 'female_c'];
  var ARR_KEYS = ['age', 'age_c', 'd', 'dc'];
  function aggregate(id, level, name, list) {
    var src = list.filter(function (u) { return u.in_source; });
    var e = { id: id, level: level, name: name, units: list.length, unitsInSource: src.length, members: list, in_source: src.length > 0 };
    if (!src.length) return e;
    SUM_KEYS.forEach(function (k) { e[k] = src.every(function (u) { return u[k] !== null; }) ? sum(src.map(function (u) { return u[k]; })) : null; });
    ARR_KEYS.forEach(function (k) {
      e[k] = src.every(function (u) { return u[k]; }) ? src.slice(1).reduce(function (a, u) { return addArr(a, u[k]); }, src[0][k].slice()) : null;
    });
    return e;
  }
  function assign(target, src) { Object.keys(src).forEach(function (k) { if (target[k] === undefined) target[k] = src[k]; }); return target; }
  function entities(ds) {
    var units = ds.units.map(function (u) { return assign({ id: u.code, level: 'unit', members: [u], units: 1, unitsInSource: u.in_source ? 1 : 0 }, u); });
    var province = assign({ id: 'province', level: 'province', members: ds.units, units: ds.units.length, in_source: true }, ds.province);
    province.unitsInSource = ds.units.filter(function (u) { return u.in_source; }).length;
    var region = ds.region ? assign({ id: 'region', level: 'region', in_source: true, members: null, units: null }, ds.region) : null;
    var others = ds.provinces.map(function (p) { return assign({ id: 'prov:' + p.name, level: 'otherProvince', in_source: true, members: null, units: null }, p); });
    var names = DISTRICTS.slice();
    ds.units.forEach(function (u) { if (names.indexOf(u.district) < 0) names.push(u.district); });
    var districts = names.map(function (n) { return aggregate('dist:' + n, 'district', 'อำเภอ' + n, ds.units.filter(function (u) { return u.district === n; })); });
    districts.forEach(function (d) { d.district = d.name.slice(5); });
    var types = [];
    ds.units.forEach(function (u) { if (types.indexOf(u.type) < 0) types.push(u.type); });
    var typeAggs = types.sort().map(function (t) { return aggregate('type:' + t, 'type', t, ds.units.filter(function (u) { return u.type === t; })); });
    var all = [province].concat(region ? [region] : [], others, districts, typeAggs, units);
    var map = {};
    all.forEach(function (e) { map[e.id] = e; });
    return { region: region, province: province, provinces: others, districts: districts, types: typeAggs, units: units, all: all, map: map };
  }

  // ------------------------------------------------------------ ตัวชี้วัดตามตัวกรอง
  /**
   * f = { i0, i1, status: total|active|cancelled, age: -1|0..6, gender: ''|male|female|unknown }
   * ต้นทางให้อายุ/เพศเฉพาะทั้งช่วงที่ดึง และไม่มีข้อมูลไขว้อายุ×เพศ
   */
  function filterLimits(ds, f) {
    var full = f.i0 === 0 && f.i1 === ds.dates.length - 1;
    var age = f.age >= 0, gender = !!f.gender;
    var reason = '';
    if ((age || gender) && !full) reason = 'ต้นทางไม่มีข้อมูลอายุ/เพศแยกรายวัน จึงใช้กับช่วงข้อมูลเต็มเท่านั้น';
    else if (age && gender) reason = 'ต้นทางไม่มีข้อมูลไขว้อายุกับเพศ';
    return { full: full, ok: !reason, reason: reason, allowAge: full && !gender, allowGender: full && !age };
  }
  function rangeSum(arr, i0, i1) { var s = 0; for (var i = i0; i <= i1; i++) s += arr[i]; return s; }
  /** คืน null เมื่อไม่มีข้อมูล (ต่างจาก 0) */
  function parts(e, ds, f) {
    if (!e || !e.in_source) return null;
    var full = f.i0 === 0 && f.i1 === ds.dates.length - 1;
    if (f.age >= 0 || f.gender) {
      if (!full || (f.age >= 0 && f.gender)) return null;
      if (f.age >= 0) return e.age ? { total: e.age[f.age], cancelled: e.age_c ? e.age_c[f.age] : null } : null;
      if (f.gender === 'unknown') return { total: e.total - e.male - e.female, cancelled: e.male_c === null || e.female_c === null ? null : e.cancelled - e.male_c - e.female_c };
      return { total: e[f.gender], cancelled: e[f.gender + '_c'] };
    }
    if (full) return { total: e.total, cancelled: e.cancelled };
    if (!e.d) return null;
    return { total: rangeSum(e.d, f.i0, f.i1), cancelled: e.dc ? rangeSum(e.dc, f.i0, f.i1) : null };
  }
  function pick(p, status) {
    if (!p) return null;
    if (status !== 'active' && status !== 'cancelled') return p.total;
    if (p.cancelled === null) return null;
    return status === 'active' ? p.total - p.cancelled : p.cancelled;
  }
  function value(e, ds, f) { return pick(parts(e, ds, f), f.status); }
  function metrics(e, ds, f) {
    var p = parts(e, ds, f), days = f.i1 - f.i0 + 1;
    var m = { total: null, active: null, cancelled: null, cancelRate: null, value: null, avg: null, cumulative: null, change: null, prev: null, days: days };
    if (!p) return m;
    m.total = p.total; m.cancelled = p.cancelled; m.active = pick(p, 'active');
    m.cancelRate = p.cancelled === null ? null : pct(p.cancelled, p.total);
    m.value = pick(p, f.status);
    m.avg = m.value === null ? null : m.value / days;
    m.cumulative = e.d ? rangeSum(e.d, 0, f.i1) : (f.i1 === ds.dates.length - 1 ? e.total : null);
    // ช่วงก่อนหน้ายาวเท่ากัน ต้องอยู่ในข้อมูลครบ
    if (e.d && f.age < 0 && !f.gender && f.i0 - days >= 0) {
      m.prev = value(e, ds, { i0: f.i0 - days, i1: f.i0 - 1, status: f.status, age: -1, gender: '' });
      m.change = m.value === null || m.prev === null ? null : pct(m.value - m.prev, m.prev);
    }
    return m;
  }

  // ------------------------------------------------------------ จัดอันดับ (คะแนนเท่ากันได้อันดับเดียวกัน)
  function rank(list, valueOf, ascending) {
    var rows = list.map(function (e) { return { e: e, v: valueOf(e), rank: null }; });
    var has = rows.filter(function (r) { return isNum(r.v); });
    var none = rows.filter(function (r) { return !isNum(r.v); });
    function key(e) { return String(e.code || e.name); }
    has.sort(function (a, b) { return (ascending ? a.v - b.v : b.v - a.v) || (key(a.e) < key(b.e) ? -1 : 1); });
    has.forEach(function (r, i) { r.rank = i && has[i - 1].v === r.v ? has[i - 1].rank : i + 1; });
    return has.concat(none);
  }

  // ------------------------------------------------------------ แนวโน้ม
  function series(e, ds, f, mode) {
    if (!e || !e.in_source || !e.d || (f.status !== 'total' && f.status && !e.dc)) return [];
    var out = [], i;
    var daily = [];
    for (i = 0; i < ds.dates.length; i++) {
      daily.push(f.status === 'active' ? e.d[i] - e.dc[i] : f.status === 'cancelled' ? e.dc[i] : e.d[i]);
    }
    if (mode === 'ma7') {
      for (i = f.i0; i <= f.i1; i++) out.push({ key: ds.dates[i], label: thaiDate(ds.dates[i], true), v: i >= 6 ? rangeSum(daily, i - 6, i) / 7 : null });
      return out;
    }
    var cum = 0;
    for (i = f.i0; i <= f.i1; i++) {
      var d = ds.dates[i];
      if (mode === 'weekly' || mode === 'monthly') {
        var key = mode === 'monthly' ? d.slice(0, 7) : addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
        var last = out[out.length - 1];
        if (!last || last.key !== key) out.push(last = { key: key, label: mode === 'monthly' ? thaiDate(d, false).replace(/^\d+ /, '') : 'สัปดาห์ ' + thaiDate(d, true), v: 0, days: 0 });
        last.v += daily[i]; last.days++;
      } else {
        cum += daily[i];
        out.push({ key: d, label: thaiDate(d, true), v: mode === 'cumulative' ? cum : daily[i] });
      }
    }
    return out;
  }
  function median(list) {
    var s = list.filter(isNum).sort(function (a, b) { return a - b; });
    if (!s.length) return null;
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  return {
    VERSION: VERSION, SOURCE_URL: SOURCE_URL, DISTRICTS: DISTRICTS, AGES: AGES, STATUS_LABEL: STATUS_LABEL,
    normalize: normalize, fromRows: fromRows, validate: validate, entities: entities, aggregate: aggregate,
    filterLimits: filterLimits, parts: parts, value: value, metrics: metrics, rank: rank, series: series,
    pct: pct, compare: compare, median: median, sum: sum,
    dateList: dateList, addDays: addDays, thaiDate: thaiDate, thaiDateTime: thaiDateTime, safeCell: safeCell
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = HCCore;
if (typeof window !== 'undefined') window.HCCore = HCCore;
