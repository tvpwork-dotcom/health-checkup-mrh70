// สร้างอัตโนมัติจาก shared/district.js ด้วย tools/sync-core.js — ห้ามแก้ไขโดยตรง
/* การเปรียบเทียบของอำเภอแม่สะเรียง (ฐาน) กับค่าเฉลี่ยจังหวัดแม่ฮ่องสอนและเขตสุขภาพที่ 1
 * แก้ที่ shared/district.js เท่านั้น แล้วรัน npm run sync
 */
var HCDistrict = (function () {
  'use strict';
  var C = typeof require === 'function' && typeof module !== 'undefined' ? require('./core.js') : window.HCCore;

  var NAME = 'แม่สะเรียง';
  /** ข้อมูลอ้างอิง: จำนวนอำเภอของจังหวัดในเขตสุขภาพที่ 1 (ใช้เป็นตัวหารค่าเฉลี่ยต่ออำเภอ ไม่ใช่ตัวเลขผลงาน) */
  var REGION_DISTRICTS = { 'เชียงใหม่': 25, 'เชียงราย': 18, 'น่าน': 15, 'พะเยา': 9, 'ลำปาง': 13, 'ลำพูน': 8, 'แพร่': 8, 'แม่ฮ่องสอน': 7 };
  var NUM_KEYS = ['total', 'cancelled', 'male', 'female', 'male_c', 'female_c'];
  var ARR_KEYS = ['age', 'age_c', 'd', 'dc'];

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function shortName(e) { return String(e.name || '').replace(/^จังหวัด/, ''); }

  /** หารยอดทุกค่าด้วย n ได้ "หน่วยเฉลี่ย" ที่คำนวณต่อด้วยสูตรกลางได้; n ไม่มี = ไม่มีข้อมูล */
  function scale(e, n, id, name) {
    var out = { id: id, name: name, divisor: n, in_source: !!(e && e.in_source !== false && n > 0) };
    if (!out.in_source) return out;
    NUM_KEYS.forEach(function (k) { out[k] = isNum(e[k]) ? e[k] / n : null; });
    ARR_KEYS.forEach(function (k) { out[k] = e[k] ? e[k].map(function (v) { return v / n; }) : null; });
    return out;
  }

  /** จำนวนอำเภอทั้งเขตจากจังหวัดที่อยู่ในข้อมูล ถ้าพบจังหวัดที่ไม่รู้จักหรือไม่ครบ = null */
  function regionDistrictCount(ds) {
    var names = ds.provinces.map(shortName).concat(NAME_PROVINCE);
    var n = 0, seen = {};
    for (var i = 0; i < names.length; i++) {
      if (!REGION_DISTRICTS[names[i]] || seen[names[i]]) return null;
      seen[names[i]] = 1; n += REGION_DISTRICTS[names[i]];
    }
    return names.length === Object.keys(REGION_DISTRICTS).length ? n : null;
  }
  var NAME_PROVINCE = 'แม่ฮ่องสอน';

  function model(ds) {
    var E = C.entities(ds);
    var base = E.map['dist:' + NAME];
    var units = E.units.filter(function (u) { return u.district === NAME; });
    var nProv = E.districts.filter(function (d) { return ds.districts.indexOf(d.district) >= 0; }).length;
    var nReg = ds.region ? regionDistrictCount(ds) : null;
    return {
      ds: ds, E: E, base: base, units: units, provDistricts: nProv, regionDistricts: nReg,
      provAvg: scale(E.province, nProv, 'provAvg', 'เฉลี่ยต่ออำเภอ จ.แม่ฮ่องสอน'),
      regAvg: scale(E.region, nReg, 'regAvg', 'เฉลี่ยต่ออำเภอ เขตสุขภาพที่ 1')
    };
  }

  // ------------------------------------------------------------ รูปแบบวันที่: วัน เดือน ปี พ.ศ.
  var MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  /** 23 ธันวาคม 2569 (ข้อความและหัวเรื่อง) */
  function dateFull(iso) { return iso ? Number(iso.slice(8, 10)) + ' ' + MONTHS[Number(iso.slice(5, 7)) - 1] + ' ' + (Number(iso.slice(0, 4)) + 543) : '–'; }
  /** 23 ธ.ค. 2569 (ตารางและการ์ดแคบ) */
  function dateShort(iso) { return C.thaiDate(iso); }
  /** 23 ธ.ค. 69 (แกนกราฟ) */
  function dateAxis(iso) { return iso ? C.thaiDate(iso, true) + ' ' + String(Number(iso.slice(0, 4)) + 543).slice(2) : '–'; }
  /** เปลี่ยนปีย่อบนป้ายแกนกราฟเป็นปีเต็ม สำหรับตารางและข้อความ */
  function longYear(label) { return String(label).replace(/((?:ค|พ|ย)\.) (\d{2})(?!\d)/g, '$1 25$2'); }
  /** 23 ธันวาคม 2569 13:25 น. (เวลาไทย) */
  function dateTimeFull(iso) {
    var t = iso ? new Date(iso).getTime() : NaN;
    if (!isFinite(t)) return '–';
    var s = new Date(t + 7 * 3600000).toISOString();
    return dateFull(s) + ' ' + s.slice(11, 16) + ' น.';
  }

  /** ดัชนีวันสุดท้ายที่จบวันแล้ว ภายในช่วงที่เลือก */
  function lastClosed(ds, i1) { return ds.partial_date && ds.dates[i1] === ds.partial_date ? i1 - 1 : i1; }
  function daily(e, status) {
    if (!e || !e.in_source || !e.d || (status !== 'total' && !e.dc)) return null;
    return e.d.map(function (v, i) { return status === 'active' ? v - e.dc[i] : status === 'cancelled' ? e.dc[i] : v; });
  }
  /** ยอด 7 วันเต็มล่าสุด เทียบ 7 วันก่อนหน้า (ข้อมูลไม่พอ = null) */
  function week(e, ds, f) {
    var d = daily(e, f.status), end = lastClosed(ds, f.i1);
    var out = { last: null, prev: null, change: null, end: end >= 0 ? ds.dates[end] : null };
    if (!d) return out;
    function total(a, b) { var s = 0; for (var i = a; i <= b; i++) s += d[i]; return s; }
    if (end - 6 >= 0) out.last = total(end - 6, end);
    if (end - 13 >= 0) out.prev = total(end - 13, end - 7);
    out.change = out.last === null || out.prev === null ? null : C.pct(out.last - out.prev, out.prev);
    return out;
  }

  function isFull(ds, f) { return f.i0 === 0 && f.i1 === ds.dates.length - 1; }
  /** สัดส่วน (%) ของกลุ่มอายุ 7 กลุ่ม ภายในหน่วยนั้น ใช้ได้เฉพาะทั้งช่วงข้อมูล */
  function ageParts(e, status) {
    if (!e || !e.in_source || !e.age || (status !== 'total' && !e.age_c)) return null;
    var v = e.age.map(function (x, i) { return status === 'active' ? x - e.age_c[i] : status === 'cancelled' ? e.age_c[i] : x; });
    var s = C.sum(v);
    return { count: v, share: v.map(function (x) { return C.pct(x, s); }) };
  }
  function genderParts(e, status) {
    if (!e || !e.in_source || !isNum(e.male) || !isNum(e.female)) return null;
    var t = [e.male, e.female, e.total - e.male - e.female];
    if (status !== 'total') {
      if (!isNum(e.male_c) || !isNum(e.female_c)) return null;
      var c = [e.male_c, e.female_c, e.cancelled - e.male_c - e.female_c];
      t = t.map(function (v, i) { return status === 'active' ? v - c[i] : c[i]; });
    }
    var s = C.sum(t);
    return { count: t, share: t.map(function (x) { return C.pct(x, s); }) };
  }

  /** ช่วงย่อยของช่วงที่เลือก: mode = day | week (จันทร์–อาทิตย์) | month; partial = ยังไม่ครบช่วงหรือมีวันที่ยังไม่จบ */
  function periods(ds, f, mode) {
    var out = [];
    for (var i = f.i0; i <= f.i1; i++) {
      var d = ds.dates[i];
      var key = mode === 'month' ? d.slice(0, 7) : mode === 'week' ? C.addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7)) : d;
      var last = out[out.length - 1];
      if (!last || last.key !== key) out.push(last = { key: key, from: i, to: i });
      last.to = i;
    }
    out.forEach(function (p) {
      var full = mode === 'week' ? 7 : mode === 'month' ? new Date(Date.UTC(Number(p.key.slice(0, 4)), Number(p.key.slice(5, 7)), 0)).getUTCDate() : 1;
      p.days = p.to - p.from + 1;
      p.partial = p.days < full || (!!ds.partial_date && ds.dates.indexOf(ds.partial_date) >= p.from && ds.dates.indexOf(ds.partial_date) <= p.to);
      var a = ds.dates[p.from], b = ds.dates[p.to];
      p.label = mode === 'month' ? dateFull(a).replace(/^\d+ /, '') : mode === 'week' && a !== b ? (a.slice(0, 7) === b.slice(0, 7) ? String(Number(a.slice(8))) : dateAxis(a)) + '–' + dateAxis(b) : dateAxis(a);
    });
    return out;
  }
  /** ยอดของหน่วยบริการแยกตามช่วงย่อย และยอดรวมอำเภอ; หน่วยที่ไม่มีข้อมูล = null ไม่ใช่ 0 */
  function unitPeriods(m, f, mode) {
    var list = periods(m.ds, f, mode);
    var rows = m.units.map(function (u) {
      var d = daily(u, f.status);
      var values = list.map(function (p) { return d ? C.sum(d.slice(p.from, p.to + 1)) : null; });
      var total = d ? C.sum(values) : null;
      var daysWith = d ? d.slice(f.i0, f.i1 + 1).filter(function (v) { return v > 0; }).length : null;
      return { u: u, values: values, total: total, avg: total === null ? null : total / (f.i1 - f.i0 + 1), daysWith: daysWith };
    });
    var has = rows.filter(function (r) { return r.total !== null; });
    var sum = list.map(function (_, k) { return has.length ? C.sum(has.map(function (r) { return r.values[k]; })) : null; });
    return { periods: list, rows: rows, sum: sum, total: has.length ? C.sum(sum) : null };
  }

  /** ค่าเฉลี่ยต่อหน่วยบริการ และร้อยละหน่วยที่มีการลงทะเบียนใน 7 วันเต็มล่าสุด */
  function perUnit(list, ds, f) {
    var src = list.filter(function (u) { return u.in_source; });
    var vals = src.map(function (u) { return C.value(u, ds, f); }).filter(isNum);
    var wk = src.map(function (u) { return week(u, ds, f).last; }).filter(isNum);
    return {
      units: src.length,
      avg: vals.length && vals.length === src.length ? C.sum(vals) / src.length : null,
      median: C.median(vals),
      active7: wk.length ? C.pct(wk.filter(function (v) { return v > 0; }).length, wk.length) : null
    };
  }

  /** ตารางหลัก: ฐาน (แม่สะเรียง) เทียบค่าเฉลี่ยจังหวัดและเขต; ส่วนต่าง = ค่าเปรียบเทียบ − ฐาน */
  function indicators(m, f) {
    var ds = m.ds, list = [m.base, m.provAvg, m.regAvg];
    var met = list.map(function (e) { return C.metrics(e, ds, f); });
    var wk = list.map(function (e) { return week(e, ds, f); });
    var full = isFull(ds, f);
    var age = list.map(function (e) { return full ? ageParts(e, f.status) : null; });
    var sex = list.map(function (e) { return full ? genderParts(e, f.status) : null; });
    var pu = [perUnit(m.units, ds, f), perUnit(m.E.units, ds, f), null];
    function row(key, label, unit, kind, get) {
      var v = [0, 1, 2].map(function (i) { var x = get(i); return isNum(x) ? x : null; });
      var cmp = function (i) {
        if (v[0] === null || v[i] === null) return { v: v[i], diff: null, index: null };
        return { v: v[i], diff: v[i] - v[0], index: kind === 'count' ? C.pct(v[i], v[0]) : null };
      };
      return { key: key, label: label, unit: unit, kind: kind, base: v[0], prov: cmp(1), reg: cmp(2) };
    }
    return [
      row('value', 'ลงทะเบียนในช่วงที่เลือก', 'คน', 'count', function (i) { return met[i].value; }),
      row('cumulative', 'ลงทะเบียนสะสมถึงวันสิ้นสุด (ก่อนหักยกเลิก)', 'คน', 'count', function (i) { return met[i].cumulative; }),
      row('active', 'ลงทะเบียนจริงในช่วง', 'คน', 'count', function (i) { return met[i].active; }),
      row('cancelled', 'ยกเลิกในช่วง', 'คน', 'count', function (i) { return met[i].cancelled; }),
      row('cancelRate', 'ร้อยละยกเลิก', '%', 'rate', function (i) { return met[i].cancelRate; }),
      row('avg', 'เฉลี่ยต่อวัน', 'คน/วัน', 'count', function (i) { return met[i].avg; }),
      row('week', 'ลงทะเบียน 7 วันเต็มล่าสุด', 'คน', 'count', function (i) { return wk[i].last; }),
      row('weekChange', '% เปลี่ยนจาก 7 วันก่อนหน้า', '%', 'rate', function (i) { return wk[i].change; }),
      row('female', 'สัดส่วนเพศหญิง', '%', 'rate', function (i) { return sex[i] && sex[i].share[1]; }),
      row('elder', 'สัดส่วนอายุ 60 ปีขึ้นไป', '%', 'rate', function (i) { return age[i] && age[i].share[6]; }),
      row('work', 'สัดส่วนอายุ 35–59 ปี', '%', 'rate', function (i) { return age[i] ? age[i].share[4] + age[i].share[5] : null; }),
      row('child', 'สัดส่วนอายุ 0–12 ปี', '%', 'rate', function (i) { return age[i] ? age[i].share[0] + age[i].share[1] : null; }),
      row('perUnit', 'เฉลี่ยต่อหน่วยบริการในช่วง', 'คน/แห่ง', 'count', function (i) { return pu[i] && pu[i].avg; }),
      row('active7', 'หน่วยบริการที่มีการลงทะเบียนใน 7 วันล่าสุด', '%', 'rate', function (i) { return pu[i] && pu[i].active7; })
    ];
  }

  /** หน่วยบริการของแม่สะเรียง พร้อมตัวชี้วัดกำกับติดตาม */
  function facilities(m, f) {
    var ds = m.ds;
    var val = function (e) { return C.value(e, ds, f); };
    var rankIn = {}, rankProv = {};
    C.rank(m.units, val).forEach(function (r) { rankIn[r.e.id] = r.rank; });
    C.rank(m.E.units, val).forEach(function (r) { rankProv[r.e.id] = r.rank; });
    var inAvg = perUnit(m.units, ds, f).avg, prAvg = perUnit(m.E.units, ds, f).avg;
    var total = val(m.base);
    return m.units.map(function (u) {
      var x = C.metrics(u, ds, f), w = week(u, ds, f), d = daily(u, f.status);
      var last = null;
      if (d) for (var i = f.i1; i >= 0; i--) if (d[i] > 0) { last = i; break; }
      var state = !u.in_source ? 'nodata' : x.value === 0 || x.value === null ? 'zero' : w.last === 0 ? 'quiet' : 'active';
      return {
        u: u, m: x, week: w, state: state,
        lastDate: last === null ? null : ds.dates[last], idleDays: last === null ? null : f.i1 - last,
        rank: rankIn[u.id], provRank: rankProv[u.id], share: C.pct(x.value, total),
        vsDistrict: x.value === null || inAvg === null ? null : x.value - inAvg,
        vsProvince: x.value === null || prAvg === null ? null : x.value - prAvg
      };
    });
  }
  var STATE_LABEL = { active: 'มีการลงทะเบียนใน 7 วันเต็มล่าสุด', quiet: 'ไม่มีการลงทะเบียนใน 7 วันเต็มล่าสุด', zero: 'ไม่มียอดในช่วงที่เลือก', nodata: 'ไม่มีข้อมูลในต้นทาง' };

  /** 7 อำเภอ และ 8 จังหวัดในเขต (จังหวัดเทียบด้วยค่าเฉลี่ยต่ออำเภอ) */
  function districtRank(m, f) {
    return C.rank(m.E.districts.filter(function (d) { return m.ds.districts.indexOf(d.district) >= 0; }), function (e) { return C.value(e, m.ds, f); });
  }
  function provinceRank(m, f) {
    var list = [m.E.province].concat(m.E.provinces).map(function (p) {
      var name = p.id === 'province' ? NAME_PROVINCE : shortName(p), n = REGION_DISTRICTS[name] || null;
      var total = C.value(p, m.ds, f);
      return { id: p.id, name: name, districts: n, total: total, avg: total === null || !n ? null : total / n };
    });
    return C.rank(list, function (e) { return e.avg; }).map(function (r) { return { rank: r.rank, p: r.e }; });
  }

  return {
    dateFull: dateFull, dateShort: dateShort, dateAxis: dateAxis, longYear: longYear, dateTimeFull: dateTimeFull,
    NAME: NAME, REGION_DISTRICTS: REGION_DISTRICTS, STATE_LABEL: STATE_LABEL,
    model: model, scale: scale, week: week, lastClosed: lastClosed, daily: daily, isFull: isFull,
    periods: periods, unitPeriods: unitPeriods, ageParts: ageParts, genderParts: genderParts, perUnit: perUnit,
    indicators: indicators, facilities: facilities, districtRank: districtRank, provinceRank: provinceRank
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = HCDistrict;
if (typeof window !== 'undefined') window.HCDistrict = HCDistrict;
