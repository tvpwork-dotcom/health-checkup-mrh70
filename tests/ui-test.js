// เปิดหน้า Dashboard จริงด้วย Chromium ไล่ทุกแท็บ ตัวกรอง และการส่งออก (ไลบรารี CDN แทนด้วยไฟล์ใน node_modules)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const LIB = { 'chart.umd': 'chart.js/dist/chart.umd.js', 'datalabels': 'chartjs-plugin-datalabels/dist/chartjs-plugin-datalabels.min.js', 'html2canvas': 'html2canvas/dist/html2canvas.min.js', 'jspdf': 'jspdf/dist/jspdf.umd.min.js', 'xlsx.full': 'xlsx/dist/xlsx.full.min.js' };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let pass = 0, fail = 0;
const check = (ok, name) => { ok ? pass++ : fail++; console.log((ok ? 'ผ่าน  ' : 'ไม่ผ่าน ') + name); };
(async () => {
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
    fs.readFile(path.join(root, 'docs', p), (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': (TYPES[path.extname(p)] || 'text/plain') + ';charset=utf-8' }); r.end(b); });
  }).listen(0);
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const ds = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/public-summary.json')));
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  let primaryDown = false;
  await ctx.route(/^https:\/\//, route => {
    const u = route.request().url(); const k = Object.keys(LIB).find(k => u.includes(k));
    if (k) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'node_modules', LIB[k])) });
    if (u.includes('public-summary.json')) {
      if (primaryDown && u.includes('datamindsets')) return route.fulfill({ status: 500, body: '' });
      return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(ds) });
    }
    route.fulfill({ contentType: 'text/css', body: '' });
  });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && !/status of 500/.test(m.text()) && errors.push(m.text()));
  const shots = path.join(root, 'tests/shots'); fs.mkdirSync(shots, { recursive: true });
  await page.goto(base); await page.waitForSelector('.kpi-value');
  const tabs = ['monitor', 'onepage', 'tracking', 'compare', 'trend', 'demography', 'status', 'facility', 'data'];
  const go = async t => { await page.evaluate(t => { location.hash = t; }, t); await page.waitForSelector('#sec-' + t); await page.waitForTimeout(200); };
  for (const t of tabs) {
    await go(t);
    check(!/undefined|NaN|\[object|Infinity/.test(await page.textContent('#content')), 'แท็บ ' + t + ' แสดงผลไม่มี undefined/NaN');
    await page.screenshot({ path: path.join(shots, t + '.png'), fullPage: true });
  }
  const pick = async (id, date) => { await page.click('#' + id + 'Btn'); await page.click('#' + id + 'Pop [data-date="' + date + '"]'); };
  await go('monitor');
  await page.click('#fStartBtn');
  check((await page.locator('#fStartPop .dp-title').textContent()) === 'ธันวาคม 2569' && await page.locator('#fStartPop .dp-day:not([disabled])').count() === ds.dates.length, 'ปฏิทินแสดงเดือนและปี พ.ศ. เลือกได้เฉพาะวันที่มีข้อมูล');
  await page.screenshot({ path: path.join(shots, 'datepicker.png') });
  await page.keyboard.press('Escape');
  check(await page.locator('#fStartPop').isHidden(), 'กด Esc ปิดปฏิทิน');
  const msr = ds.units.filter(u => u.district === 'แม่สะเรียง');
  const src = msr.filter(u => u.in_source);
  const sum = a => a.reduce((x, y) => x + y, 0);
  const fmt = v => v.toLocaleString('en-US', { maximumFractionDigits: 0 });
  const kpi = async label => (await page.locator('.kpi', { hasText: label }).first().locator('.kpi-value').textContent()).trim();
  const dl = async (sel, name) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click(sel)]); const p = path.join(shots, d.suggestedFilename()); await d.saveAs(p); check(fs.statSync(p).size > 100, name); return p; };
  await go('monitor');
  check(await kpi('ลงทะเบียนในช่วงที่เลือก') === fmt(sum(src.map(u => u.total))), 'ยอดแม่สะเรียงตรงกับไฟล์ข้อมูล ' + sum(src.map(u => u.total)));
  await pick('fStart', ds.dates[15]); await pick('fEnd', ds.dates[21]);
  check(await kpi('ลงทะเบียนในช่วงที่เลือก') === fmt(sum(src.map(u => sum(u.d.slice(15, 22))))), 'กรองช่วงวันที่ 16–22 ได้ยอดตรง');
  await go('demography');
  check((await page.textContent('#content')).includes('ไม่มีข้อมูลอายุ'), 'ช่วงวันที่บางส่วนไม่แสดงอายุ/เพศ');
  await page.click('#resetBtn'); await go('monitor');
  await page.selectOption('#fStatus', 'cancelled');
  check(await kpi('ลงทะเบียนในช่วงที่เลือก') === fmt(sum(src.map(u => u.cancelled))), 'กรองสถานะยกเลิก');
  for (const t of tabs) { await go(t); if (/undefined|NaN|Infinity/.test(await page.textContent('#content'))) check(false, 'สถานะยกเลิก แท็บ ' + t); }
  await page.click('#resetBtn');
  await pick('fStart', ds.dates[0]); await pick('fEnd', ds.dates[2]);
  for (const t of tabs) { await go(t); const txt = await page.textContent('#content'); check(!/undefined|NaN|Infinity/.test(txt), 'ช่วงที่ยอดเป็นศูนย์ แท็บ ' + t); }
  await page.click('#resetBtn');
  await go('facility');
  check(await page.locator('#sec-facility table.t:has([data-sort^="tFac:"]) tbody tr').count() === msr.length, 'ตารางหน่วยบริการครบ ' + msr.length + ' แห่ง');
  await page.selectOption('#vState', 'nodata');
  check(await page.locator('#sec-facility table.t:has([data-sort^="tFac:"]) tbody tr').count() === msr.length - src.length, 'กรองหน่วยที่ไม่มีข้อมูล');
  await page.selectOption('#vState', '');
  await page.fill('#vSearch', '11205'); await page.waitForTimeout(600);
  check(await page.locator('#sec-facility table.t:has([data-sort^="tFac:"]) tbody tr').count() === 1, 'ค้นหาด้วยรหัส');
  await page.click('[data-unit="11205"]'); await page.waitForSelector('#cU1');
  check(true, 'ดูรายละเอียดหน่วยบริการ');
  await page.screenshot({ path: path.join(shots, 'facility-detail.png'), fullPage: true });
  await page.click('#resetBtn');
  await dl('[data-x="xlsx:tFac"]', 'ส่งออก Excel ตาราง');
  const c = fs.readFileSync(await dl('[data-x="csv:tFac"]', 'ส่งออก CSV'));
  check(c[0] === 0xEF && c[1] === 0xBB && c[2] === 0xBF, 'CSV มี BOM');
  await dl('[data-png="cF1"]', 'ส่งออกกราฟ PNG');
  const XLSX = require('xlsx'); const wb = XLSX.readFile(await dl('#exportAllBtn', 'ส่งออก Excel ทุกหมวด'));
  check(['เทียบค่าเฉลี่ย', 'หน่วยบริการ อ.แม่สะเรียง', 'ข้อมูลรายวัน'].every(n => wb.SheetNames.includes(n)), 'Excel มีชีตครบ (' + wb.SheetNames.length + ' ชีต)');
  check(XLSX.utils.sheet_to_json(wb.Sheets['หน่วยบริการ อ.แม่สะเรียง'], { header: 1 }).some(r => r[2] === '06859'), 'HCODE เก็บเลข 0 นำหน้าใน Excel');
  await go('tracking');
  for (const [mode, name] of [['day', 'รายวัน'], ['week', 'รายสัปดาห์'], ['month', 'รายเดือน']]) {
    await page.click('[data-freq="' + mode + '"]');
    const sumRow = page.locator('#sec-tracking table.period tr.sum td');
    check((await sumRow.nth(1).textContent()).trim() === fmt(sum(src.map(u => u.total))), 'Monitor ' + name + ' ยอดรวมตรง');
    await page.screenshot({ path: path.join(shots, 'tracking-' + mode + '.png'), fullPage: true });
  }
  await page.click('[data-freq="day"]');
  const lanes = () => page.evaluate(() => { const c = window.Chart.getChart(document.getElementById('cLanes')); return { sets: c.data.datasets.length, days: c.data.labels.length, total: c.data.datasets.reduce((a, d) => a + d.data.reduce((x, y) => x + (y || 0), 0), 0), heights: c.data.datasets.map(d => Math.round(c.scales[d.yAxisID].height)) }; });
  const all = await lanes();
  check(all.sets === msr.length && all.days === ds.dates.length && all.total === sum(src.map(u => u.total)), 'กราฟรวมแยกหน่วย: ครบ ' + msr.length + ' แถว ทุกวัน และยอดตรง');
  check(all.heights.every(h => h > 45), 'กราฟรวมแยกหน่วย: ทุกแถวสูงพอให้อ่านตัวเลข');
  await (await page.$('#cLanes')).screenshot({ path: path.join(shots, 'lanes.png') });
  check(await page.locator('.tile').count() === msr.length, 'ภาพรวม: การ์ดสถานะครบ ' + msr.length + ' แห่ง');
  check(sum((await page.locator('.stat b').allTextContents()).map(Number)) === msr.length, 'ภาพรวม: จำนวนตามสถานะรวมครบทุกแห่ง');
  check(sum((await page.locator('.tile-num b').allTextContents()).map(t => t === 'N/A' ? 0 : Number(t.replace(/,/g, '')))) === sum(src.map(u => u.total)), 'ภาพรวม: ยอดรายหน่วยรวมตรงกับยอดอำเภอ');
  const heads = await page.locator('#sec-tracking .card-head h3').allTextContents();
  check(heads.length === 5 && heads[0].includes('ภาพรวม') && heads[4].includes('ตาราง'), 'ลำดับหัวข้อ: ภาพรวมก่อน แล้วรายละเอียด');
  await page.click('.tile[data-mu]');
  check(await page.locator('.ucard').count() === 1 && await page.locator('.tile').count() === msr.length, 'กดการ์ดภาพรวมแล้วดูรายละเอียดเฉพาะหน่วย โดยภาพรวมยังครบ');
  await page.click('.part [data-mu=""]');
  check(await page.locator('.ucard').count() === msr.length, 'การ์ดแยกหน่วยครบ ' + msr.length + ' แห่ง');
  await page.selectOption('#vMu', '11205');
  check((await lanes()).sets === 1, 'กราฟรวมแสดงเฉพาะหน่วยที่เลือก');
  check(await page.locator('.ucard').count() === 1 && await kpi('ยอดในช่วงที่เลือก') === fmt(ds.units.find(u => u.code === '11205').total), 'เลือกหน่วยบริการเดียว');
  await page.click('[data-range="14"]');
  check(await kpi('ยอดในช่วงที่เลือก') === fmt(sum(ds.units.find(u => u.code === '11205').d.slice(-14))), 'เลือกช่วง 14 วันล่าสุด');
  await dl('[data-x="xlsx:tMon"]', 'ส่งออกตารางติดตาม');
  await page.click('#resetBtn');
  // ประเด็นสำคัญต้องสั้นและตรงเรื่อง
  await go('monitor');
  check((await page.locator('#sec-monitor .key-points li b').allTextContents()).join('|') === 'เปรียบเทียบ|ผลงานรวม|หน่วยบริการ|กลุ่มอายุ|แนวโน้ม', 'ภาพรวมสรุปเฉพาะประเด็นสำคัญ');
  const regionTotal = sum(ds.units.filter(u => u.in_source).map(u => u.total)) / 7;
  const avgNums = (await page.locator('.avg-bar b').allTextContents()).map(t => Number(t.replace(/,/g, '')));
  check(avgNums.length === 3 && avgNums[0] === sum(src.map(u => u.total)) && Math.abs(avgNums[1] - regionTotal) < 0.06, 'เปรียบเทียบภาพรวม: อำเภอ และเฉลี่ยต่ออำเภอของจังหวัด (÷7) ตรงกับข้อมูล');
  check((await page.textContent('#sec-monitor .avg-grid')).includes('÷ 103 อำเภอ'), 'เปรียบเทียบภาพรวม: ระบุวิธีคิดค่าเฉลี่ยต่ออำเภอ');
  for (const t of tabs.filter(t => t !== 'onepage' && t !== 'data')) {
    await go(t);
    const n = await page.locator('#sec-' + t + ' .chart-analysis li').count();
    check(n >= 1 && n <= 6, 'แท็บ ' + t + ' ข้อความวิเคราะห์กระชับ (' + n + ' ข้อ)');
  }
  // วันที่ทุกจุดต้องเป็น วัน เดือน ปี พ.ศ.
  const badDate = /\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}|20[2-3]\d(?![\d-])|\d (ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)(?! ?\d{2})/;
  for (const t of tabs) {
    await go(t);
    const bad = await page.evaluate(src => {
      const re = new RegExp(src);
      const texts = document.body.innerText.split('\n');
      document.querySelectorAll('#content canvas').forEach(c => { const ch = window.Chart.getChart(c); if (ch) texts.push(...ch.data.labels.map(String)); });
      document.querySelectorAll('#content [title]').forEach(e => texts.push(e.title));
      return texts.filter(x => re.test(x)).slice(0, 3);
    }, badDate.source);
    check(bad.length === 0, 'แท็บ ' + t + ' วันที่เป็น วัน เดือน ปี พ.ศ. ' + bad.join(' | '));
  }
  check((await page.locator('#fStartBtn').textContent()).trim() === '1 ธันวาคม 2569', 'ช่องเลือกวันที่แสดงเป็น พ.ศ.');
  // สรุป 3 ยอด ทุกแท็บ ทั้งอำเภอและจังหวัด
  const prov = { total: sum(ds.units.filter(u => u.in_source).map(u => u.total)), cancelled: sum(ds.units.filter(u => u.in_source).map(u => u.cancelled)) };
  const mine = { total: sum(src.map(u => u.total)), cancelled: sum(src.map(u => u.cancelled)) };
  const want = [mine.total, mine.total - mine.cancelled, mine.cancelled, prov.total, prov.total - prov.cancelled, prov.cancelled].map(fmt).join('|');
  for (const t of tabs.filter(t => t !== 'onepage')) {
    await go(t);
    check((await page.locator('.tri-nums b, .tri-cmp b').allTextContents()).join('|') === want, 'แท็บ ' + t + ' สรุป 3 ยอดอำเภอและจังหวัดตรงกับข้อมูล');
  }
  await go('monitor');
  await page.selectOption('#fStatus', 'cancelled');
  check((await page.locator('.tri-nums b, .tri-cmp b').allTextContents()).join('|') === want, 'สรุป 3 ยอดไม่เปลี่ยนตามตัวกรองสถานะ');
  await page.click('#resetBtn');
  await go('onepage');
  const op = await page.locator('#onepage .op-kpis .kpi-value').allTextContents();
  check(op[0].trim() === fmt(mine.total) && op[1].trim() === fmt(mine.total - mine.cancelled) && op[2].trim().startsWith(fmt(mine.cancelled)), 'One Page แสดง 3 ยอด');
  // ทุกกราฟและทุกการ์ดตัวเลขต้องมีตารางที่ส่งออกได้
  for (const t of tabs) {
    await go(t);
    const missing = await page.evaluate(() => {
      const ids = new Set(Array.from(document.querySelectorAll('#content [data-x^="xlsx:"]')).map(b => b.dataset.x.slice(5)));
      const own = { cTrend: 'tTrend' };
      const out = Array.from(document.querySelectorAll('#content canvas')).map(c => c.id).filter(id => !(ids.has(id) || ids.has(own[id]) || (/^cm/.test(id) && ids.has('tMon')) || /^o[DTUA]$/.test(id) && ids.has(id)));
      if (document.querySelector('#content .kpi-grid') && !Array.from(ids).some(i => /^tKpi/.test(i))) out.push('KPI');
      return out;
    });
    check(missing.length === 0, 'แท็บ ' + t + ' ทุกกราฟมีตารางส่งออกได้ ' + missing.join(', '));
  }
  const csvRows = async id => fs.readFileSync(await dl('[data-x="csv:' + id + '"]', 'CSV ' + id)).toString('utf8').split('\r\n');
  await go('tracking');
  let rowsCsv = await csvRows('cMon');
  check(rowsCsv.filter(r => /^"\d+ ธ\.ค\. 2569/.test(r)).length === ds.dates.length, 'ตารางกราฟแนวโน้มส่งออกครบทุกวัน');
  check((await csvRows('tStat')).filter(r => msr.some(u => r.startsWith('"' + u.code + '"'))).length === msr.length, 'ตารางสถานะส่งออกครบ ' + msr.length + ' แห่ง');
  await go('facility');
  rowsCsv = await csvRows('tHeat');
  check(rowsCsv.some(r => r.split('","').length === ds.dates.length + 2), 'ปฏิทินรายวันส่งออกครบทุกวัน ไม่จำกัด 31 วัน');
  await go('facility');
  const nums = async sel => (await page.locator(sel).allTextContents()).map(t => Number(t.replace(/[^\d]/g, '') || 0));
  const foot = await nums('#sec-facility table.heat tfoot td');
  const dayWant = ds.dates.map((_, i) => sum(src.map(u => u.d[i])));
  check(foot.length === ds.dates.length + 1 && foot[0] === sum(dayWant) && foot.slice(1).join() === dayWant.join(), 'ปฏิทิน: แถวรวมทั้งอำเภอรายวันตรงกับข้อมูล');
  check(sum(await nums('#sec-facility table.heat tbody td.sumcol')) === sum(dayWant), 'ปฏิทิน: คอลัมน์รวมรายหน่วยบวกกันได้ยอดอำเภอ');
  check((await csvRows('tHeat')).some(r => r.startsWith('"รวมทั้งอำเภอ","' + sum(dayWant) + '"')), 'ปฏิทินที่ส่งออกมีแถวรวม');
  await page.fill('#vSearch', '11205'); await page.waitForTimeout(600);
  check((await page.locator('#sec-facility table.heat tfoot th').textContent()) === 'รวมหน่วยที่แสดง', 'ปฏิทิน: เมื่อกรองหน่วย ป้ายแถวรวมระบุว่ารวมเฉพาะที่แสดง');
  await page.click('#resetBtn');
  await (await page.$('#sec-facility .heat-wrap')).screenshot({ path: path.join(shots, 'heat.png') });
  await go('tracking');
  await page.click('details[data-tid="cMon"] summary'); await page.click('[data-freq="week"]');
  check(!(await page.locator('details[data-tid="cMon"]').getAttribute('open') !== null), 'ซ่อนตารางแล้วยังซ่อนอยู่หลังเปลี่ยนมุมมอง');
  await page.click('[data-freq="day"]');
  await dl('#exportAllBtn', 'ส่งออก Excel ทุกหมวดหลังเพิ่มตาราง');
  await go('onepage');
  const fits = () => page.evaluate(() => Array.from(document.querySelectorAll('#onepage, #onepage .op-card')).filter(e => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2).map(e => e.id || e.querySelector('h4').textContent));
  for (const [layout, label] of [['p169', '16:9'], ['a4l', 'A4 แนวนอน'], ['a4p', 'A4 แนวตั้ง']]) {
    await page.selectOption('#vLayout', layout); await page.waitForTimeout(300);
    const over = await fits();
    check(over.length === 0, 'One Page ' + label + ' เนื้อหาไม่ล้นกรอบ ' + over.join(', '));
    await (await page.$('#onepage')).screenshot({ path: path.join(shots, 'onepage-' + layout + '.png') });
  }
  await page.selectOption('#vLayout', 'p169');
  const credit = 'พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง';
  for (const sel of ['.developer-credit-header', '.footer', '#onepage .op-f']) {
    const txt = await page.textContent(sel);
    check(txt.includes(credit) && !txt.includes('กลุ่มงานดิจิทัล'), 'ข้อความผู้พัฒนา ' + sel);
  }
  const png = fs.readFileSync(await dl('[data-op="hd"]', 'One Page PNG Full HD'));
  check(png.readUInt32BE(16) === 1920 && png.readUInt32BE(20) === 1080, 'PNG ขนาด 1920×1080');
  const k4 = fs.readFileSync(await dl('[data-op="4k"]', 'One Page PNG 4K'));
  check(k4.readUInt32BE(16) === 3840 && k4.readUInt32BE(20) === 2160, 'PNG ขนาด 3840×2160');
  await dl('[data-op="pdf"]', 'One Page PDF');
  await dl('[data-op="xlsx"]', 'One Page Excel');
  await page.setViewportSize({ width: 390, height: 800 });
  for (const t of tabs) { await go(t); check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), 'มือถือไม่ล้นแนวนอน ' + t); }
  await go('monitor'); await page.screenshot({ path: path.join(shots, 'mobile.png') });
  primaryDown = true;
  await page.click('#refreshBtn'); await page.waitForTimeout(800);
  check((await page.textContent('#dataState')).includes('สำเร็จ'), 'แหล่งข้อมูลหลักล่ม ใช้แหล่งสำรองได้');
  check(errors.length === 0, 'ไม่มี error ใน console ' + errors.slice(0, 5).join(' | '));
  await browser.close(); srv.close();
  console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
