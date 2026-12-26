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
  let primaryDown = false, served = ds, gate = null, isAdminNow = true, authDelay = 0, twoStep = '';
  const authCalls = [];
  await ctx.route(/^https:\/\//, route => {
    const u = route.request().url(); const k = Object.keys(LIB).find(k => u.includes(k));
    if (k) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'node_modules', LIB[k])) });
    if (u.includes('AKfycbwISnVZpvV0HIrbc')) { // ระบบสมาชิกจำลอง ไม่เรียกของจริง
      const q = JSON.parse(route.request().postData() || '{}'); authCalls.push(q.action);
      const otp = () => !twoStep ? { ok: true, session: 'tok-test' } : twoStep === 'setup' && !q.code ? { ok: false, need: 'setup', secret: 'ABCDEFGHIJKLMNOP', uri: 'otpauth://totp/test?secret=ABCDEFGHIJKLMNOP' } : q.code === '123456' ? { ok: true, session: 'tok-test' } : { ok: false, need: twoStep, message: q.code ? 'รหัส 6 หลักไม่ถูกต้อง' : 'กรอกรหัสจากแอป', secret: 'ABCDEFGHIJKLMNOP', uri: 'otpauth://totp/test?secret=ABCDEFGHIJKLMNOP' };
      const a = q.action === 'totpStart' ? { ok: true, secret: 'ABCDEFGHIJKLMNOP', uri: 'otpauth://totp/test?secret=ABCDEFGHIJKLMNOP' } : q.action === 'totpEnable' ? { ok: q.code === '123456', message: 'เปิดใช้แล้ว' } : q.action === 'login' ? (q.password === 'Test123456' && q.site === 'v1' ? otp() : { ok: false, message: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' }) : q.action === 'enter' ? { ok: q.code === 'good123', session: 'tok-test' } : q.action === 'whoami' ? { ok: q.session === 'tok-test', admin: isAdminNow } : { ok: true };
      const reply = () => route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(a) });
      return authDelay ? new Promise(res => setTimeout(res, authDelay)).then(reply) : reply();
    }
    if (u.includes('site-status-')) return gate === null ? route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '' }) : route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(gate) });
    if (u.includes('public-summary.json')) {
      if (primaryDown && u.includes('datamindsets')) return route.fulfill({ status: 500, body: '' });
      return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(served) });
    }
    const fa = path.join(root, 'node_modules/@fortawesome/fontawesome-free');
    if (u.includes('font-awesome') && fs.existsSync(fa)) {
      const f = u.includes('/webfonts/') ? path.join(fa, 'webfonts', u.split('/webfonts/')[1].split('?')[0]) : path.join(fa, 'css/all.min.css');
      return route.fulfill({ contentType: f.endsWith('.css') ? 'text/css' : 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) });
    }
    route.fulfill({ contentType: 'text/css', body: '' });
  });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && !/status of (500|404)/.test(m.text()) && errors.push(m.text()));
  const shots = path.join(root, 'tests/shots'); fs.mkdirSync(shots, { recursive: true });
  await page.goto(base); await page.waitForSelector('#sec-perf table.heat');
  // วันข้อมูลที่ดึงระหว่างวัน แสดงเวลาของข้อมูล (fetched_at 02:20Z = 09:20 น.)
  const top = await page.textContent('#metaBox') + await page.textContent('#banners') + await page.textContent('#sec-perf');
  check(top.includes('23 ธันวาคม 2569 ณ เวลา 09:20 น.') && !/ระหว่างวัน\)|ยังไม่จบ|Partial/.test(top), 'วันล่าสุดแสดง "ณ เวลา" ของข้อมูล ไม่มีคำว่ายังไม่จบวัน');
  const tabs = ['perf', 'monitor', 'onepage', 'compare', 'trend', 'demography', 'status', 'facility', 'data'];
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
  const size = () => page.evaluate(() => { const c = document.getElementById('cF1'); return [c.clientWidth, c.clientHeight]; });
  const before = await size();
  const cpng = fs.readFileSync(await dl('[data-png="cF1"]', 'ส่งออกกราฟ PNG'));
  check(cpng.readUInt32BE(16) === 3840 && cpng.readUInt32BE(20) === 2160, 'รูปกราฟ 3840×2160 (16:9)');
  fs.writeFileSync(path.join(shots, 'chart-export.png'), cpng);
  await page.waitForTimeout(300);
  check(JSON.stringify(await size()) === JSON.stringify(before), 'บันทึกรูปแล้วกราฟบนหน้าเว็บกลับขนาดเดิม');
  const XLSX = require('xlsx'); const wb = XLSX.readFile(await dl('#exportAllBtn', 'ส่งออก Excel ทุกหมวด'));
  check(['เทียบค่าเฉลี่ย', 'หน่วยบริการ อ.แม่สะเรียง', 'ข้อมูลรายวัน'].every(n => wb.SheetNames.includes(n)), 'Excel มีชีตครบ (' + wb.SheetNames.length + ' ชีต)');
  check(XLSX.utils.sheet_to_json(wb.Sheets['หน่วยบริการ อ.แม่สะเรียง'], { header: 1 }).some(r => r[2] === '06859'), 'HCODE เก็บเลข 0 นำหน้าใน Excel');
  // ประเด็นสำคัญต้องสั้นและตรงเรื่อง
  await go('monitor');
  check((await page.locator('#sec-monitor .key-points li b').allTextContents()).join('|') === 'เปรียบเทียบ|ผลงานรวม|หน่วยบริการ|กลุ่มอายุ|แนวโน้ม', 'ภาพรวมสรุปเฉพาะประเด็นสำคัญ');
  const regionTotal = sum(ds.units.filter(u => u.in_source).map(u => u.total)) / 7;
  const avgNums = (await page.locator('.avg-bar b').allTextContents()).map(t => Number(t.replace(/,/g, '')));
  check(avgNums.length === 3 && avgNums[0] === sum(src.map(u => u.total)) && Math.abs(avgNums[1] - regionTotal) < 0.06, 'เปรียบเทียบภาพรวม: อำเภอ และเฉลี่ยต่ออำเภอของจังหวัด (÷7) ตรงกับข้อมูล');
  check((await page.textContent('#sec-monitor .avg-grid')).includes('÷ 103 อำเภอ'), 'เปรียบเทียบภาพรวม: ระบุวิธีคิดค่าเฉลี่ยต่ออำเภอ');
  for (const t of tabs.filter(t => !['perf', 'onepage', 'data'].includes(t))) {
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
  for (const t of tabs.filter(t => t !== 'onepage' && t !== 'perf')) {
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
      const out = Array.from(document.querySelectorAll('#content canvas')).map(c => c.id).filter(id => !(ids.has(id) || ids.has(own[id]) || /^o[DTUA]$/.test(id) && ids.has(id)));
      if (document.querySelector('#content .kpi-grid') && !Array.from(ids).some(i => /^tKpi/.test(i))) out.push('KPI');
      return out;
    });
    check(missing.length === 0, 'แท็บ ' + t + ' ทุกกราฟมีตารางส่งออกได้ ' + missing.join(', '));
  }
  const csvRows = async id => fs.readFileSync(await dl('[data-x="csv:' + id + '"]', 'CSV ' + id)).toString('utf8').split('\r\n');
  // อินโฟกราฟิกสรุปบนสุดของแท็บภาพรวม
  await go('monitor');
  const cond = await page.locator('.condbox li').allTextContents();
  check(cond.length === 4 && cond[0].includes('11.30 น.') && cond[1].includes('2FA') && cond[3] === 'แหล่งข้อมูล Person: HDC · Type 1, 3 · Nation = 099 · ตัดข้อมูลคนตายออก · ข้อมูล ณ พฤศจิกายน 2569' && await page.locator('.condbox').isVisible(), 'กล่องเงื่อนไขมุมขวาบนครบ 4 ข้อ');
  const stamp = 'อัปเดตล่าสุด ณ วันพุธที่ 23 ธันวาคม 2569 เวลา 09:20 น.'; // เวลาที่ดึงข้อมูล ตรงกับ "ณ เวลา"
  const headRows = ['ยอดลงทะเบียนจริง (หักยกเลิกแล้ว)', 'แหล่งข้อมูลผลงาน: Doctor Assist กระทรวงสาธารณสุข'];
  const tail = [stamp, 'แหล่งข้อมูลประชากรเป้าหมาย: Person HDC. สสจ.มส. ณ พ.ย.2569', 'พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง'];
  const csvInfo = await csvRows('tInfo');
  check(csvInfo.slice(-3).join('|') === tail.map(x => '"' + x + '"').join('|'), 'CSV ท้ายไฟล์มีเวลาอัปเดตล่าสุดและแหล่งข้อมูล');
  check(csvInfo.slice(0, 2).join('|').replace(/^\uFEFF/, '') === headRows.map(x => '"' + x + '"').join('|') && csvInfo.filter(r => r.includes('Doctor Assist')).length === 1, 'CSV แถวบนมียอดจริงและแหล่งข้อมูลผลงาน ไม่ซ้ำท้ายไฟล์');
  const X = require('xlsx'); const infoWb = X.readFile(await dl('[data-x="xlsx:tInfo"]', 'Excel สรุป'));
  check(X.utils.sheet_to_json(infoWb.Sheets[infoWb.SheetNames[0]], { header: 1 }).slice(-3).map(r => r[0]).join('|') === tail.join('|'), 'Excel ท้ายชีตมีเวลาอัปเดตล่าสุดและแหล่งข้อมูล');
  check(X.utils.sheet_to_json(infoWb.Sheets[infoWb.SheetNames[0]], { header: 1 }).slice(0, 2).map(r => r[0]).join('|') === headRows.join('|'), 'Excel แถวบนมียอดจริงและแหล่งข้อมูลผลงาน');
  await page.evaluate(() => { window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.__copied = t; return Promise.resolve(); } } }); });
  await page.click('[data-x="copy:tInfo"]');
  check((await page.evaluate(() => window.__copied)).endsWith(tail.join('\n')), 'คัดลอกท้ายข้อความมีเวลาอัปเดตล่าสุดและแหล่งข้อมูล');
  check(await page.evaluate(() => window.TablePNG.stamp()) === stamp, 'รูปที่บันทึกใช้เวลาอัปเดตล่าสุดเดียวกัน');
  const act = (a, b) => sum(src.map(u => u[a] - u[b]));
  const igNums = async sel => (await page.locator(sel).allTextContents()).map(t => Number(t.replace(/,/g, '')));
  check((await page.locator('#sec-monitor > *').first().getAttribute('class')).includes('ig-grid'), 'อินโฟกราฟิกอยู่บนสุดของแท็บภาพรวม');
  const lastDay = sum(src.map(u => u.d[ds.dates.length - 1] - u.dc[ds.dates.length - 1]));
  check((await igNums('.ig-num b')).join() === [act('total', 'cancelled'), lastDay].join() && (await igNums('.ig-pair b')).join() === [act('male', 'male_c'), act('female', 'female_c')].join(), 'ยอดสะสม ยอดวันล่าสุด ชาย หญิง ตรงกับข้อมูล (ยอดจริง)');
  const ageWant = ds.ages.map((_, i) => sum(src.map(u => u.age[i] - u.age_c[i])));
  check((await igNums('.ig-age b')).join() === ageWant.join() && ageWant.length === 7, 'ช่วงอายุครบ 7 กลุ่มและตรงกับข้อมูล');
  check(await page.locator('.ig-table tbody tr').count() === msr.length && (await page.locator('.ig-table tbody tr:has-text("น้ำดิบ") td').allTextContents()).slice(1).every(v => v === 'N/A'), 'ตารางครบ ' + msr.length + ' แห่ง หน่วยไม่มีข้อมูลเป็น N/A');
  check((await igNums('.ig-table tfoot td'))[0] === act('total', 'cancelled'), 'แถวยอดรวมของตารางตรง');
  const lead = ['ยอดลงทะเบียนจริง (หักยกเลิกแล้ว)', 'แหล่งข้อมูลผลงาน: Doctor Assist กระทรวงสาธารณสุข']; // ย้ายขึ้นด้านบน ไม่พิมพ์ซ้ำด้านล่าง
  const bottom = ['แหล่งข้อมูลประชากรเป้าหมาย: Person HDC. สสจ.มส. ณ พ.ย.2569', 'พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง'].join('|');
  check((await page.locator('#igShot .ig-lead').innerHTML()) === lead.join('<br>'), 'ใต้หัวอินโฟกราฟิกมียอดจริงและแหล่งข้อมูลผลงาน');
  check((await page.locator('.header-lead > div').allTextContents()).join('|') === lead.join('|'), 'หัวหน้าเว็บมียอดจริงและแหล่งข้อมูลผลงาน');
  check(await page.locator('#igShot .ig-foot').innerHTML().then(h => h.split('<br>').join('|')) === bottom, 'ท้ายอินโฟกราฟิกเหลือแหล่งข้อมูลประชากรและเครดิต ไม่ซ้ำกับหัว');
  check((await page.locator('.footer > div').allTextContents()).join('|') === bottom, 'ท้ายหน้าเว็บเหลือแหล่งข้อมูลประชากรและเครดิต');
  check((await page.locator('#igShot .ig-date').textContent()).startsWith('อัปเดตล่าสุด ณ วัน'), 'แถบวันเวลาของอินโฟกราฟิกขึ้นต้น อัปเดตล่าสุด ณ วัน');
  const info = await csvRows('tInfo');
  check(info.some(r => r.startsWith('"","ยอดรวม","' + act('total', 'cancelled') + '"')), 'ส่งออกตารางสรุปได้');
  await pick('fStart', ds.dates[0]); await pick('fEnd', ds.dates[2]);
  check((await igNums('.ig-num b'))[0] === act('total', 'cancelled'), 'อินโฟกราฟิกไม่เปลี่ยนตามตัวกรองช่วงวันที่');
  await page.click('#resetBtn');
  await page.evaluate(() => { const real = window.html2canvas; window.html2canvas = (el, o) => real(el, Object.assign({}, o, { onclone: (doc, copy) => { o.onclone(doc, copy); window.__head = copy.querySelector('.ig-head').textContent; window.html2canvas = real; } })); });
  const png1 = fs.readFileSync(await dl('[data-infopng]', 'บันทึกอินโฟกราฟิกเป็นรูปภาพ'));
  check(png1.readUInt32BE(16) === 3840 && png1.readUInt32BE(20) === 2160, 'รูปอินโฟกราฟิก 3840×2160 (16:9) ได้ ' + png1.readUInt32BE(16) + '×' + png1.readUInt32BE(20));
  fs.writeFileSync(path.join(shots, 'info-export.png'), png1);
  check((await page.evaluate(() => window.__head)).split('อัปเดตล่าสุด').length === 2, 'รูปส่งออกมีคำ อัปเดตล่าสุด แถวเดียว ไม่ซ้ำ');
  check(await page.locator('#igShot.ig-export, #igShot .ig-body').count() === 0, 'บันทึกรูปแล้วอินโฟกราฟิกบนหน้าเว็บคงเดิม');
  await (await page.$('#igShot')).screenshot({ path: path.join(shots, 'info.png') });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.reload(); await page.waitForSelector('#igShot'); await page.waitForTimeout(400); // โหลดที่ขนาดมือถือจริง
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), 'อินโฟกราฟิกบนมือถือไม่ล้นแนวนอน');
  await (await page.$('#igShot')).screenshot({ path: path.join(shots, 'info-mobile.png') });
  await page.setViewportSize({ width: 1440, height: 1000 });
  // แท็บแรก: Monitor ผลการดำเนินงาน
  await page.goto(base); await page.waitForSelector('#sec-perf');
  check((await page.locator('#nav a').first().textContent()).trim() === 'Monitor ผลการดำเนินงาน', 'Monitor ผลการดำเนินงาน เป็นแท็บแรกและหน้าเริ่มต้น');
  check(!(await page.locator('#nav').textContent()).includes('Monitor สถานบริการ'), 'ลบแท็บ Monitor สถานบริการ แล้ว');
  const nums = async sel => (await page.locator(sel).allTextContents()).map(t => Number(t.replace(/[^\d]/g, '') || 0));
  const all = ds.units.filter(u => u.in_source);
  const table = page.locator('#sec-perf table.heat'), dayWant = ds.dates.map((_, k) => sum(src.map(u => u.d[k] - u.dc[k])));
  const foot = await nums('#sec-perf table.heat tfoot td');
  check((await table.locator('tfoot th').textContent()) === 'รวมทั้งอำเภอ' && foot.length === ds.dates.length + 1 && foot[0] === sum(dayWant) && foot.slice(1).join() === dayWant.join(), 'ปฏิทิน: แถวรวมทั้งอำเภอรายวันตรงกับข้อมูล');
  check(await table.locator('tbody tr').count() === msr.length && sum(await nums('#sec-perf table.heat tbody tr td:first-of-type')) === sum(dayWant) && await table.locator('thead th.sumcol').count() === 1 && await table.locator('td.sumcol').count() === msr.length + 1, 'ปฏิทิน: ครบทุกหน่วย มีคอลัมน์รวมด้านหน้าคอลัมน์เดียว บวกได้ยอดอำเภอ');
  const rows = await csvRows('tHeat');
  check(rows.some(r => r.startsWith('"รวมทั้งอำเภอ","' + sum(dayWant) + '"')) && rows.some(r => r === '"สถานะ","ลงทะเบียนจริง (หักยกเลิกแล้ว)"') && rows.some(r => r.split('","').length === ds.dates.length + 2), 'ส่งออกปฏิทินครบทุกวัน มีแถวรวมและคอลัมน์รวมด้านหน้าคอลัมน์เดียว');
  // ตารางข้อมูลแยกรายวันใต้ปฏิทิน
  const logRows = () => page.locator('#sec-perf table.t tbody tr').count();
  const total = ds.dates.length * msr.length;
  check(await logRows() === 25 && (await page.textContent('#sec-perf .pager')).includes('จาก ' + total), 'ตารางรายวัน: เริ่มที่ 25 แถวต่อหน้า จากทั้งหมด ' + total);
  check((await page.locator('#vSize option').allTextContents()).join('|') === '10 แถว|25 แถว|50 แถว|100 แถว|ทั้งหมด', 'ตารางรายวัน: เลือกจำนวนต่อหน้า 10/25/50/100/ทั้งหมด');
  await page.selectOption('#vSize', '0');
  check(await logRows() === total && (await page.textContent('#sec-perf .pager')).includes('หน้า 1 / 1'), 'ตารางรายวัน: แสดงทั้งหมดได้');
  check((await page.locator('#sec-perf table.t thead th').allTextContents()).slice(3).join('|') === 'ลงทะเบียนก่อนหักยกเลิก|ลงทะเบียนจริง|ยกเลิก', 'ตารางรายวัน: ลำดับคอลัมน์ ก่อนหัก จริง ยกเลิก');
  await page.selectOption('#vSize', '100');
  check(await logRows() === 100, 'ตารางรายวัน: แสดง 100 แถว');
  await page.click('#sec-perf .pager button:has-text("หน้าสุดท้าย")');
  check(await logRows() === (total % 100 || 100), 'ตารางรายวัน: ไปหน้าสุดท้ายได้');
  await pick('tFrom', ds.dates[20]); await pick('tTo', ds.dates[21]);
  check(await logRows() === 2 * msr.length && (await page.textContent('#sec-perf .pager')).includes('หน้า 1 / 1'), 'ตารางรายวัน: เลือกช่วงวันที่ได้และกลับหน้าแรก');
  const lrows = await csvRows('tLog');
  check(lrows.filter(r => /^"\d+ ธ\.ค\. 2569"/.test(r)).length === 2 * msr.length && lrows.some(r => r.startsWith('"ช่วงวันที่ของตาราง"')), 'ตารางรายวัน: ส่งออกครบตามช่วงของตาราง');
  const dataLines = rs => rs.filter(r => /^"\d+ ธ\.ค\. 2569/.test(r)).length;
  await page.selectOption('#vScope', 'all');
  check(dataLines(await csvRows('tLog')) === total, 'ส่งออกข้อมูลทั้งหมดทุกวันได้ แม้ตารางกรองช่วงวันที่อยู่');
  await page.selectOption('#vSize', '10'); await page.selectOption('#vScope', 'page');
  check(dataLines(await csvRows('tLog')) === 10, 'ส่งออกเฉพาะหน้าที่แสดงได้');
  await page.selectOption('#vScope', 'range'); await page.selectOption('#vSize', '25');
  check((await page.locator('#sec-perf table.heat thead th.d').count()) === ds.dates.length, 'ช่วงวันที่ของตารางไม่กระทบปฏิทิน');
  await pick('tFrom', ds.dates[22]);
  check(await logRows() === msr.length, 'ตารางรายวัน: วันเริ่มเกินวันสิ้นสุด ระบบขยับวันสิ้นสุดตาม');
  await go('monitor'); await page.click('#resetBtn'); await go('perf');
  check(await logRows() === 25, 'คืนค่าเริ่มต้นตารางรายวัน');
  check(await page.locator('.filterbar').isHidden() && await page.locator('#fbToggle').count() === 0, 'แท็บปฏิทินซ่อนแถบตัวกรองกลาง');
  await go('monitor'); await page.selectOption('#fStatus', 'cancelled'); await go('perf');
  check((await nums('#sec-perf table.heat tfoot td'))[0] === sum(dayWant), 'ปฏิทินแสดงยอดจริงเสมอ แม้แท็บอื่นเลือกสถานะยกเลิก');
  await go('monitor'); await page.click('#resetBtn'); await go('perf');
  await page.screenshot({ path: path.join(shots, 'perf.png') });
  await (await page.$('#sec-perf .card:nth-of-type(2)')).screenshot({ path: path.join(shots, 'perf-log.png') });
  
  await go('facility');
  check(await page.locator('#sec-facility table.heat').count() === 0, 'ย้ายปฏิทินออกจากแท็บหน่วยบริการแล้ว');
  await go('monitor');
  await page.click('details[data-tid="cCum"] summary'); await go('facility'); await go('monitor');
  check((await page.locator('details[data-tid="cCum"]').getAttribute('open')) === null, 'ซ่อนตารางแล้วยังซ่อนอยู่เมื่อกลับมาที่แท็บ');
  await dl('#exportAllBtn', 'ส่งออก Excel ทุกหมวดหลังเพิ่มตาราง');
  // ปุ่ม PNG 16:9 ทุกแถบที่มี Excel/CSV/คัดลอก (ยกเว้นแถบของอินโฟกราฟิกที่มีปุ่มบันทึกรูปแล้ว)
  const missing = [];
  for (const t of tabs) {
    await go(t); await page.waitForTimeout(200);
    missing.push(...await page.evaluate(tab => Array.from(document.querySelectorAll('#content [data-x^="csv:"]')).filter(b => !b.closest('.ig-grid') && b.parentNode.querySelectorAll('.tp-png').length !== 1).map(b => tab + ':' + b.dataset.x), t));
  }
  check(missing.length === 0, 'ทุกตารางที่มี Excel/CSV/คัดลอก มีปุ่ม PNG หนึ่งปุ่ม ' + missing.join(', '));
  const shot = async (sel, name) => {
    const img = fs.readFileSync(await dl(sel, 'PNG ' + name));
    check(img.readUInt32BE(16) === 3840 && img.readUInt32BE(20) === 2160, 'PNG ' + name + ' 3840×2160');
    fs.writeFileSync(path.join(shots, 'table-' + name + '.png'), img);
  };
  await go('perf'); await shot('#sec-perf .tools:has([data-x="csv:tHeat"]) .tp-png', 'calendar'); await shot('[data-logpng]', 'log');
  await go('facility'); await shot('#sec-facility .tools:has([data-x="csv:tFac"]) .tp-png', 'facility');
  check(await page.locator('#content [hidden] table').count() === 0, 'ไม่มีตารางชั่วคราวค้างหลังบันทึกรูป');
  await go('onepage');
  check(await page.locator('#sec-onepage .tools:has(#vLayout) .tp-png').count() === 0, 'แถบ One Page มีเฉพาะปุ่มรูปเดิม');
  // กราฟทุกตัวมีปุ่ม PNG และบันทึกได้ 16:9 จริง
  let charts = 0; const bad = [];
  for (const t of tabs) {
    await go(t); await page.waitForTimeout(200);
    const ids = await page.evaluate(() => Array.from(document.querySelectorAll('#content canvas')).map(c => c.id));
    for (const id of ids) {
      const btn = page.locator('#content button[data-png="' + id + '"]');
      if (await btn.count() !== 1 || !(await btn.isVisible())) { bad.push(t + ':' + id + ' ไม่มีปุ่ม'); continue; }
      const size = () => page.evaluate(id => { const c = document.getElementById(id); return c.clientWidth + 'x' + c.clientHeight; }, id);
      const before = await size();
      const [d] = await Promise.all([page.waitForEvent('download'), btn.click()]);
      const img = fs.readFileSync(await d.path());
      if (img.readUInt32BE(16) !== 3840 || img.readUInt32BE(20) !== 2160) bad.push(t + ':' + id + ' ขนาดผิด');
      if (id === 'oD' || id === 'oT') fs.writeFileSync(path.join(shots, 'chart-' + id + '.png'), img);
      await page.waitForTimeout(150);
      if (await size() !== before) bad.push(t + ':' + id + ' ขนาดบนหน้าเปลี่ยน ' + before + ' → ' + await size());
      if (await page.locator('#content .tp-chart-png').count()) bad.push(t + ' มีปุ่มกราฟซ้ำ');
      charts++;
    }
  }
  check(charts > 0 && bad.length === 0, 'กราฟทุกตัว (' + charts + ') ส่งออก PNG 3840×2160 ได้ ' + bad.join(', '));
  await go('onepage');
  const fits = () => page.evaluate(() => Array.from(document.querySelectorAll('#onepage, #onepage .op-card')).filter(e => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2).map(e => e.id || e.querySelector('h4').textContent));
  for (const [layout, label] of [['p169', '16:9'], ['a4l', 'A4 แนวนอน'], ['a4p', 'A4 แนวตั้ง']]) {
    await page.selectOption('#vLayout', layout); await page.waitForTimeout(300);
    const over = await fits();
    check(over.length === 0, 'One Page ' + label + ' เนื้อหาไม่ล้นกรอบ ' + over.join(', '));
    await (await page.$('#onepage')).screenshot({ path: path.join(shots, 'onepage-' + layout + '.png') });
  }
  for (const layout of ['a4l', 'a4p']) {
    await page.selectOption('#vLayout', layout); await page.waitForTimeout(300);
    const img = fs.readFileSync(await dl('[data-op="hd"]', 'One Page PNG ' + layout));
    check(img.readUInt32BE(16) === 1920 && img.readUInt32BE(20) === 1080, 'One Page ' + layout + ' ส่งออกภาพ 16:9');
    fs.writeFileSync(path.join(shots, 'export-' + layout + '.png'), img);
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
  // หลายปี: เลื่อนวันที่ของ fixture ให้คร่อม ธ.ค. 2569 กับ ม.ค. 2570 (เฉพาะในการทดสอบ)
  const shift = s => s && new Date(Date.parse(s + 'T00:00:00Z') + 20 * 864e5).toISOString().slice(0, 10);
  served = { ...ds, dates: ds.dates.map(shift), start: shift(ds.start), end: shift(ds.end), partial_date: shift(ds.partial_date) };
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => { localStorage.clear(); location.hash = 'perf'; }); await page.reload(); await page.waitForSelector('#sec-perf table.heat');
  const enabled = () => page.locator('.mbtn:not([disabled])').allTextContents();
  const footNums = async () => (await page.locator('#sec-perf table.heat tfoot td').allTextContents()).map(v => Number(v.replace(/[^\d]/g, '') || 0));
  const wantFor = key => served.dates.map((d, i) => d.startsWith(key) ? i : -1).filter(i => i >= 0).map(i => sum(src.map(u => u.d[i] - u.dc[i])));
  check(await page.locator('.f-range').isHidden() && (await page.locator('#vYear option').allTextContents()).join('|') === '2570|2569', 'เลือกปี พ.ศ. ได้ ใหม่สุดอยู่บน');
  check((await enabled()).join('|') === 'ม.ค.|ทั้งปี' && await page.locator('.mbtn').count() === 13 && (await page.locator('.mbtn[aria-pressed="true"]').textContent()) === 'ม.ค.', 'เปิดมาที่เดือนล่าสุด เดือนที่ไม่มีข้อมูลกดไม่ได้');
  await page.selectOption('#vYear', '2026');
  check((await enabled()).join('|') === 'ธ.ค.|ทั้งปี', 'เปลี่ยนปีแล้วปุ่มเดือนตามข้อมูลของปีนั้น');
  let yWant = wantFor('2026-12'), f = await footNums();
  check(f.length === yWant.length + 1 && f[0] === sum(yWant) && f.slice(1).join() === yWant.join(), 'ธ.ค. 2569: แสดงเฉพาะ ' + yWant.length + ' วันของเดือนนั้น ยอดรวมตรง');
  await page.click('.mbtn:has-text("ทั้งปี")');
  f = await footNums();
  check(f.length === 13 && f[0] === sum(yWant) && f[12] === sum(yWant) && sum(f.slice(1, 12)) === 0 && await page.locator('#sec-perf table.heat thead th.d').count() === 12, 'ทั้งปี 2569: 12 คอลัมน์รายเดือน ยอดรวมตรง');
  check((await page.locator('#sec-perf table.heat tfoot td').nth(1).textContent()) === '–', 'ทั้งปี: เดือนที่ไม่มีข้อมูลแสดง – ไม่ใช่ 0');
  await page.screenshot({ path: path.join(shots, 'perf-year.png') });
  check((await csvRows('tHeat')).some(r => r === '"ปี","2569"'), 'ไฟล์ส่งออกระบุปีที่เลือก');
  await page.selectOption('#vYear', '2027');
  f = await footNums();
  check(f.length === 13 && f[1] === sum(wantFor('2027-01')), 'เปลี่ยนปีขณะดูทั้งปี ยังดูทั้งปีต่อ');
  await page.click('.mbtn:has-text("ม.ค.")');
  check((await footNums()).length === wantFor('2027-01').length + 1, 'กดเดือนกลับเป็นรายวัน');
  await page.screenshot({ path: path.join(shots, 'perf-month.png') });
  await go('monitor');
  check(await page.locator('.f-range').isVisible(), 'แท็บอื่นยังเลือกช่วงวันที่ได้');
  served = ds;
  // ปิดปรับปรุงเว็บ
  gate = { open: false, message: 'ปรับปรุงถึง 18.00 น. <b>x</b>' };
  await page.reload(); await page.waitForSelector('#sg');
  const g = await page.textContent('#sg');
  check(g.includes('ขออภัย เว็บไซต์อยู่ระหว่างปรับปรุง') && g.includes('ปรับปรุงถึง 18.00 น. <b>x</b>') && await page.locator('#sg b').count() === 0, 'ปิดเว็บ: แสดงหน้าปรับปรุงและข้อความจากผู้ดูแลเป็นตัวอักษรเท่านั้น');
  check(await page.locator('.app').isHidden(), 'ปิดเว็บ: ซ่อน Dashboard');
  check((await page.locator('#sg a.sg-admin').getAttribute('href')).startsWith('https://script.google.com/'), 'ปิดเว็บ: มีลิงก์เข้าหลังบ้าน');
  check(g.includes('พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง'), 'ปิดเว็บ: มีข้อความผู้พัฒนา');
  await page.screenshot({ path: path.join(shots, 'maintenance.png') });
  await page.setViewportSize({ width: 390, height: 800 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2 && document.getElementById('sg').scrollWidth <= window.innerWidth + 2), 'ปิดเว็บ: มือถือไม่ล้นแนวนอน');
  await page.screenshot({ path: path.join(shots, 'maintenance-mobile.png') });
  await page.setViewportSize({ width: 1440, height: 1000 });
  // ผู้ดูแลดูได้แม้ปิดปรับปรุง
  check((await page.locator('#sg a.sg-members').getAttribute('href')).startsWith('https://script.google.com/') && authCalls.length === 0, 'ปิดเว็บ: มีลิงก์หน้าสมาชิก และคนทั่วไปไม่ถูกเรียกระบบสมาชิก');
  const enter = async code => { await page.goto('about:blank'); await page.goto(base + '#admin=' + code); };
  await enter('bad999'); await page.waitForSelector('#sg');
  check(await page.locator('.app').isHidden() && !page.url().includes('admin='), 'รหัสผู้ดูแลผิด: ยังปิด และลบรหัสออกจากแถบที่อยู่');
  await enter('good123'); await page.waitForSelector('#sg-badge'); await page.waitForSelector('#sec-monitor, #sec-perf');
  check(await page.locator('.app').isVisible() && await page.locator('#sg').count() === 0 && !page.url().includes('admin='), 'ผู้ดูแล: ดูเว็บได้แม้ปิดปรับปรุง มีแถบแจ้งว่าปิดอยู่');
  await page.screenshot({ path: path.join(shots, 'maintenance-admin.png') });
  isAdminNow = false;
  await page.reload(); await page.waitForSelector('#sg');
  check(await page.locator('.app').isHidden(), 'สิทธิ์ผู้ดูแลถูกถอน: กลับเป็นหน้าปิด');
  isAdminNow = true;
  await page.reload(); await page.waitForSelector('#sg-badge');
  await Promise.all([page.waitForEvent('load'), page.click('#sg-badge button')]); await page.waitForSelector('#sg');
  check(await page.evaluate(() => !localStorage.getItem('ms-v2-session')) && authCalls.includes('logout'), 'ออกจากโหมดผู้ดูแล: ลบโทเคนและเห็นหน้าปิด');
  authDelay = 8000;
  await enter('slow999'); await page.waitForTimeout(6500);
  check(await page.locator('.app').isHidden(), 'ระบบสมาชิกตอบช้า: หน้าเว็บไม่โผล่ระหว่างรอ');
  await page.waitForSelector('#sg', { timeout: 20000 });
  authDelay = 0;
  gate = { open: true };
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))]);
  await page.waitForSelector('#sec-monitor, #sec-perf');
  check(await page.locator('#sg').count() === 0 && await page.locator('.app').isVisible(), 'เปิดเว็บ: หน้าเดิมกลับมาเอง');
  gate = null;
  await page.reload(); await page.waitForSelector('#sec-monitor, #sec-perf');
  check(await page.locator('.app').isVisible(), 'ไม่มีไฟล์สถานะ: เว็บเปิดตามปกติ');
  // บังคับล็อกอิน (ระบบสมาชิกจำลอง)
  check(await page.locator('#au').count() === 0, 'ไม่ได้บังคับล็อกอิน: เข้าดูได้เลย');
  gate = { open: true, login_required: true };
  await page.reload(); await page.waitForSelector('#au');
  check((await page.textContent('#au')).includes('เข้าสู่ระบบ') && await page.locator('#au [data-go="register"], #au [data-go="forgot"]').count() === 2, 'บังคับล็อกอิน: ขึ้นหน้าเข้าสู่ระบบ มีลงทะเบียนและลืมรหัสผ่าน');
  const appLinks = async (where) => {
    const l = await page.$$eval('#au .au-apps a', (as) => as.map((a) => [a.href, a.target, a.rel, a.querySelector('i').getBoundingClientRect().width > 0]));
    check(l.length === 2 && l[0][0] === 'https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2' && l[1][0] === 'https://apps.apple.com/app/google-authenticator/id388497605' && l.every((x) => x[1] === '_blank' && x[2].includes('noopener')), where + ': มีลิงก์ดาวน์โหลด Google Authenticator ทั้ง Android และ iPhone');
  };
  await appLinks('หน้าล็อกอิน');
  await page.screenshot({ path: path.join(shots, 'login.png') });
  await page.setViewportSize({ width: 390, height: 800 });
  check(await page.evaluate(() => document.getElementById('au').scrollWidth <= window.innerWidth + 2), 'หน้าล็อกอินบนมือถือไม่ล้นแนวนอน');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.fill('#au input[name=email]', 'tester@example.com'); await page.fill('#au input[name=password]', 'Wrong123456'); await page.click('#au .au-go');
  await page.waitForFunction(() => document.querySelector('#au .au-msg').textContent.includes('ไม่ถูกต้อง'));
  check(await page.locator('#au').count() === 1, 'รหัสผ่านผิด: ยังอยู่หน้าล็อกอิน');
  isAdminNow = false;
  await page.fill('#au input[name=password]', 'Test123456'); await page.click('#au .au-go');
  await page.waitForSelector('#au', { state: 'detached' }); await page.waitForSelector('#au-out');
  check(await page.locator('#au-change').isVisible() && await page.locator('.app').isVisible(), 'ล็อกอินสำเร็จ: เข้าดูได้ มีปุ่มเปลี่ยนรหัสผ่านและออกจากระบบ');
  await Promise.all([page.waitForEvent('load'), page.click('#au-out')]); await page.waitForSelector('#au');
  check(await page.evaluate(() => !localStorage.getItem('ms-v2-session')), 'ออกจากระบบ: กลับไปหน้าล็อกอิน');
  // ยืนยันตัวตน 2 ชั้น
  const signin = async () => { await page.fill('#au input[name=email]', 'tester@example.com'); await page.fill('#au input[name=password]', 'Test123456'); await page.click('#au .au-go'); };
  twoStep = 'totp'; await signin(); await page.waitForSelector('#au input[name=code]');
  check(await page.locator('#au-out').count() === 0, '2 ชั้น: ใส่รหัสผ่านถูกแล้วยังต้องกรอกรหัส 6 หลัก');
  await page.fill('#au input[name=code]', '000000'); await page.click('#au .au-go');
  await page.waitForFunction(() => document.querySelector('#au .au-msg').textContent.includes('ไม่ถูกต้อง'));
  check(await page.locator('#au input[name=code]').count() === 1, '2 ชั้น: รหัสผิดเข้าไม่ได้');
  await page.fill('#au input[name=code]', '123456'); await page.click('#au .au-go');
  await page.waitForSelector('#au', { state: 'detached' }); await page.waitForSelector('#au-out');
  check(await page.locator('#au-2fa').count() === 0 && await page.locator('#au-change').count() === 1, '2 ชั้น: รหัสถูกเข้าได้ ไม่มีปุ่มยืนยันตัวตน 2 ชั้นบนหัวเว็บแล้ว');
  await Promise.all([page.waitForEvent('load'), page.click('#au-out')]); await page.waitForSelector('#au');
  twoStep = 'setup'; await signin(); await page.waitForSelector('#au .au-qr img');
  check((await page.textContent('#au .au-secret')).includes('ABCD EFGH') && (await page.getAttribute('#au .au-qr img', 'src')).startsWith('data:image/'), '2 ชั้น: ระบบบังคับตั้งค่า ขึ้นหน้า QR ตอนล็อกอิน พร้อมรหัสตั้งค่า');
  await appLinks('หน้าตั้งค่า');
  await page.screenshot({ path: path.join(shots, 'totp-setup.png') });
  await page.setViewportSize({ width: 390, height: 800 });
  check(await page.evaluate(() => document.getElementById('au').scrollWidth <= window.innerWidth + 2), '2 ชั้น: หน้าตั้งค่าบนมือถือไม่ล้นแนวนอน');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.fill('#au input[name=code]', '123456'); await page.click('#au .au-go');
  await page.waitForSelector('#au', { state: 'detached' });
  twoStep = '';
  await Promise.all([page.waitForEvent('load'), page.click('#au-out')]); await page.waitForSelector('#au');
  gate = { open: true, login_required: false };
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))]);
  await page.waitForSelector('#sec-monitor, #sec-perf'); await page.waitForTimeout(500);
  check(await page.locator('#au').count() === 0, 'ปิดบังคับล็อกอิน: หน้าเดิมกลับมาเอง');
  gate = null; isAdminNow = true;
  await page.goto(base + '?login=test'); await page.waitForSelector('#au');
  check(true, 'เปิดด้วย ?login=test ดูหน้าล็อกอินได้');
  await page.goto(base); await page.waitForSelector('#sec-monitor, #sec-perf');
  gate = { open: false }; await page.reload(); await page.waitForSelector('#sg');
  gate = { open: true, login_required: true }; await page.reload();
  check(await page.waitForSelector('#au', { timeout: 8000 }).then(() => true, () => false), 'เคยเห็นหน้าปิด แล้วเปิดคืนพร้อมบังคับล็อกอิน: ขึ้นหน้าล็อกอินตั้งแต่รอบแรก');
  gate = null; await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#sec-monitor, #sec-perf');
  // ปิดทีละแท็บ (hidden_tabs ในไฟล์สถานะ)
  const navIds = () => page.$$eval('#nav .nav-btn', as => as.map(a => a.getAttribute('href').slice(1)));
  gate = { open: true, hidden_tabs: ['perf', 'trend'] };
  await page.goto(base); await page.waitForSelector('#sec-monitor');
  check(JSON.stringify(await navIds()) === JSON.stringify(tabs.filter(t => t !== 'perf' && t !== 'trend')), 'ปิดแท็บ: ปุ่มแท็บที่ปิดไม่ขึ้นบนเมนู และแท็บเริ่มต้นเป็นแท็บแรกที่เปิด');
  await page.evaluate(() => { location.hash = 'trend'; }); await page.waitForTimeout(300);
  check(await page.locator('#sec-monitor').count() === 1 && await page.locator('#sec-trend').count() === 0 && page.url().endsWith('#monitor'), 'ปิดแท็บ: เข้าลิงก์ตรงของแท็บที่ปิด ย้ายไปแท็บแรกที่เปิด');
  const sheetNames = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('#exportAllBtn')]); return require('xlsx').readFile(await d.path()).SheetNames; };
  const fewer = await sheetNames();
  await page.screenshot({ path: path.join(shots, 'tabs-hidden.png') });
  await page.evaluate(() => localStorage.setItem('ms-v2-session', 'tok-test')); await page.reload(); await page.waitForSelector('#sec-monitor, #sec-perf');
  check((await navIds()).length === 9 && await page.locator('#nav .fa-eye-slash').count() === 2, 'ปิดแท็บ: ผู้ดูแลที่ล็อกอินเห็นครบ มีไอคอนบอกแท็บที่ปิด');
  const everySheet = await sheetNames();
  check(fewer.length > 0 && fewer.length < everySheet.length && fewer.every(n => everySheet.includes(n)), 'ปิดแท็บ: ส่งออกทั้งหมดของคนทั่วไปไม่รวมตารางของแท็บที่ปิด (' + fewer.length + '/' + everySheet.length + ' ชีต)');
  await page.evaluate(() => localStorage.removeItem('ms-v2-session'));
  gate = { open: true, hidden_tabs: tabs };
  await page.reload(); await page.waitForSelector('#content .state-box');
  check((await page.textContent('#content')).includes('ยังไม่มีแท็บที่เปิดให้ดู') && (await navIds()).length === 0 && await page.locator('#exportAllBtn').isHidden(), 'ปิดครบทุกแท็บ: แสดงข้อความ ไม่มีปุ่มส่งออก');
  gate = { open: true, hidden_tabs: [] };
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))]);
  await page.waitForSelector('#sec-monitor, #sec-perf');
  check((await navIds()).length === 9 && await page.locator('#exportAllBtn').isVisible(), 'เปิดแท็บคืนระหว่างเปิดหน้าอยู่: หน้าโหลดใหม่เอง ครบ 9 แท็บ');
  gate = null; await page.evaluate(() => localStorage.clear()); await page.goto(base); await page.waitForSelector('#sec-monitor, #sec-perf');
  // เวลาอัปเดตเปลี่ยนตามข้อมูลกลางเอง ไม่ต้องกดโหลดใหม่
  const clocked = await ctx.newPage(); clocked.on('pageerror', e => errors.push(e.message));
  await clocked.clock.install(); await clocked.goto(base + '#compare'); await clocked.waitForSelector('#sec-compare');
  const upd = () => clocked.textContent('#metaBox');
  const oldMeta = await upd();
  await clocked.evaluate(() => { window.__same = true; });
  served = { ...ds, batch_id: 'B-NEW', fetched_at: '2026-12-23T08:30:00.000Z', published_at: '2026-12-23T15:31:00+07:00' };
  await clocked.clock.runFor('01:05');
  await clocked.waitForFunction(() => document.querySelector('#metaBox').textContent.includes('15:30'), null, { timeout: 8000 }).catch(() => {});
  check(!oldMeta.includes('15:30') && (await upd()).includes('23 ธันวาคม 2569 15:30 น.') && await clocked.locator('#sec-compare').count() === 1 && await clocked.evaluate(() => window.__same === true), 'ข้อมูลกลางเปลี่ยน: "อัปเดตล่าสุด" เปลี่ยนเองตามรอบตรวจ อยู่แท็บเดิม ไม่โหลดหน้าใหม่');
  check(await clocked.evaluate(() => window.DATA.updatedAt.includes('15:30')), 'ข้อมูลกลางเปลี่ยน: เวลาในไฟล์ส่งออกเปลี่ยนตาม');
  served = ds; // ชุดเก่ากว่า (เช่นแหล่งสำรองยังไม่ทัน) ต้องไม่ทับ
  await clocked.clock.runFor('01:05'); await clocked.waitForTimeout(500);
  check((await upd()).includes('15:30'), 'ได้ชุดที่เก่ากว่ากลับมา: ไม่ทับข้อมูลใหม่');
  served = { ...ds, batch_id: 'B-NEW2', fetched_at: '2026-12-23T09:45:00.000Z', published_at: '2026-12-23T16:46:00+07:00' };
  await clocked.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await clocked.waitForFunction(() => document.querySelector('#metaBox').textContent.includes('16:45'), null, { timeout: 8000 }).catch(() => {});
  check((await upd()).includes('16:45'), 'กลับมาเปิดแท็บ: ตรวจข้อมูลกลางทันที');
  served = ds; await clocked.close(); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#sec-monitor, #sec-perf');
  primaryDown = true;
  await page.click('#refreshBtn'); await page.waitForTimeout(800);
  check((await page.textContent('#dataState')).includes('สำเร็จ'), 'แหล่งข้อมูลหลักล่ม ใช้แหล่งสำรองได้');
  check(errors.length === 0, 'ไม่มี error ใน console ' + errors.slice(0, 5).join(' | '));
  await browser.close(); srv.close();
  console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
