// ตรวจสูตรเปรียบเทียบกับการคำนวณตรงจากไฟล์ข้อมูลจริง (ยอดรวม ไม่มีข้อมูลรายบุคคล)
const test = require('node:test'), assert = require('node:assert');
const D = require('../shared/district.js'), C = require('../shared/core.js');
const ds = require('./fixtures/public-summary.json');
const m = D.model(ds), full = { i0: 0, i1: ds.dates.length - 1, status: 'total', age: -1, gender: '' };
const msr = ds.units.filter(u => u.district === 'แม่สะเรียง' && u.in_source);
const sum = a => a.reduce((x, y) => x + y, 0);
const rows = f => Object.fromEntries(D.indicators(m, f || full).map(r => [r.key, r]));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' != ' + b);

test('ฐานคือผลรวมหน่วยบริการอำเภอแม่สะเรียง', () => {
  assert.strictEqual(rows().value.base, sum(msr.map(u => u.total)));
  assert.strictEqual(rows().cancelled.base, sum(msr.map(u => u.cancelled)));
});
test('ค่าเฉลี่ยต่ออำเภอ: จังหวัด ÷ 7 และเขต ÷ 103', () => {
  assert.strictEqual(m.provDistricts, 7);
  assert.strictEqual(m.regionDistricts, 103);
  near(rows().value.prov.v, ds.province.total / 7);
  near(rows().value.reg.v, ds.region.total / 103);
});
test('ส่วนต่าง = ค่าเปรียบเทียบ − ฐาน และดัชนีฐาน = 100', () => {
  const r = rows().value;
  near(r.prov.diff, r.prov.v - r.base);
  near(r.reg.index, r.reg.v / r.base * 100);
});
test('ร้อยละยกเลิกคิดจากยอดรวมของพื้นที่', () => {
  near(rows().cancelRate.prov.v, ds.province.cancelled / ds.province.total * 100);
  near(rows().cancelRate.reg.v, ds.region.cancelled / ds.region.total * 100);
});
test('7 วันเต็มล่าสุดไม่รวมวันที่ยังไม่จบ', () => {
  const end = ds.partial_date ? ds.dates.length - 2 : ds.dates.length - 1;
  assert.strictEqual(rows().week.base, sum(msr.map(u => sum(u.d.slice(end - 6, end + 1)))));
});
test('ช่วงวันที่บางส่วนไม่มีสัดส่วนอายุ/เพศ (N/A)', () => {
  const r = rows({ ...full, i0: 10 });
  assert.strictEqual(r.female.base, null);
  assert.strictEqual(r.elder.prov.v, null);
});
test('ข้อมูลไม่พอสำหรับ 7 วัน = N/A ไม่ใช่ 0', () => {
  assert.strictEqual(rows({ ...full, i1: 3 }).week.base, null);
});
test('หน่วยที่ไม่มีในต้นทางเป็น N/A ไม่ใช่ศูนย์', () => {
  const f = D.facilities(m, full), none = f.filter(x => !x.u.in_source);
  assert.strictEqual(f.length, ds.units.filter(u => u.district === 'แม่สะเรียง').length);
  none.forEach(x => { assert.strictEqual(x.m.value, null); assert.strictEqual(x.state, 'nodata'); });
});
test('จังหวัดในเขตที่ไม่รู้จัก ไม่เดาตัวหาร', () => {
  const x = D.model({ ...ds, provinces: ds.provinces.concat([{ ...ds.provinces[0], name: 'จังหวัดทดสอบ' }]) });
  assert.strictEqual(x.regionDistricts, null);
  assert.strictEqual(D.indicators(x, full)[0].reg.v, null);
});
test('อันดับจังหวัดในเขตเรียงตามค่าเฉลี่ยต่ออำเภอ', () => {
  const p = D.provinceRank(m, full);
  assert.strictEqual(p.length, 8);
  assert.strictEqual(sum(p.map(x => x.p.total)), ds.region.total);
});
test('รายวัน สัปดาห์ เดือน รวมแล้วเท่ากัน และหน่วยไม่มีข้อมูลเป็น null', () => {
  const total = sum(msr.map(u => u.total));
  for (const mode of ['day', 'week', 'month']) {
    const x = D.unitPeriods(m, full, mode);
    assert.strictEqual(x.total, total, mode);
    assert.strictEqual(sum(x.sum), total, mode);
    x.rows.filter(r => !r.u.in_source).forEach(r => { assert.strictEqual(r.total, null); assert.ok(r.values.every(v => v === null)); });
  }
});
test('สัปดาห์เริ่มวันจันทร์ และช่วงไม่ครบถูกทำเครื่องหมาย', () => {
  const w = D.periods(ds, full, 'week');
  assert.strictEqual(sum(w.map(p => p.days)), ds.dates.length);
  w.slice(1).forEach(p => assert.strictEqual(new Date(ds.dates[p.from] + 'T00:00:00Z').getUTCDay(), 1));
  w.forEach(p => assert.strictEqual(p.partial, p.days < 7 || (!!ds.partial_date && ds.dates.indexOf(ds.partial_date) >= p.from && ds.dates.indexOf(ds.partial_date) <= p.to)));
  assert.strictEqual(D.periods(ds, full, 'month')[0].partial, true);
});
test('สำเนาใน docs ตรงกับ shared', () => {
  const fs = require('fs'), path = require('path');
  for (const n of ['core.js', 'district.js']) {
    const out = fs.readFileSync(path.join(__dirname, '../docs/assets/js', n), 'utf8');
    assert.ok(out.endsWith(fs.readFileSync(path.join(__dirname, '../shared', n), 'utf8')), n);
  }
  assert.ok(C.VERSION);
});
test('ไฟล์หน้าเว็บอ้างเลขรุ่นตรงกับ package.json (กันเบราว์เซอร์ใช้ไฟล์เก่าค้าง)', () => {
  const fs = require('fs'), path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '../docs/index.html'), 'utf8');
  const version = require('../package.json').version;
  const own = [...html.matchAll(/(?:src|href)="((?:assets\/|config\.js)[^"]*)"/g)].map(m => m[1]);
  assert.strictEqual(own.length, 10);
  own.forEach(u => assert.ok(u.endsWith('?v=' + version), u));
});
