/* ล็อกอิน ลงทะเบียน ลืม/เปลี่ยนรหัสผ่าน: ไฟล์กลางใช้ร่วมกันทุกเว็บ (หลังบ้านอยู่ใน backend/ ของ Version2)
 * แสดงเมื่อไฟล์สถานะมี "login_required": true (อ่านโดย site-gate.js) หรือเปิดด้วย ?login=test
 * ยืนยันตัวตน 2 ชั้น (Google Authenticator) ต้องมี qrcode.js อยู่โฟลเดอร์เดียวกับไฟล์นี้
 * สิทธิ์ตรวจที่เซิร์ฟเวอร์ หน้านี้เก็บเฉพาะโทเคนการเข้าใช้ เป็นการกั้นหน้าจอ ไม่ได้ปกป้องไฟล์ข้อมูลสาธารณะ
 *
 * เว็บอื่นใส่หลัง site-gate.js:
 *   <script src="assets/js/auth.js" data-auto data-site="v1|province"
 *           data-auth="URL เว็บแอปชุด Anyone" data-members="URL หน้าสมาชิก"
 *           data-title="ชื่อระบบ" data-credit="ข้อความผู้พัฒนา" data-toolbar=".toolbar"></script>
 *   data-auto = กั้นหน้าเองโดยไม่ต้องแก้โค้ดเว็บ; ไม่ใส่ = เว็บเรียก MSAuth.required() / MSAuth.data() เอง
 */
var MSAuth = (function () {
  'use strict';
  var me = document.currentScript;
  var attr = function (n) { return (me && me.getAttribute('data-' + n)) || ''; };
  var cfg = window.DASHBOARD_CONFIG || {}, KEY = 'ms-v2-session', memory = '';
  var API = attr('auth') || cfg.authUrl, SITE_ID = attr('site') || 'v2';
  var TEST = /[?&]login=test\b/.test(location.search);
  if (!API) return null;
  function info(k) { return attr(k) || (window.SITE || {})[k] || ''; }
  if (location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) location.replace('https:' + location.href.slice(5));
  function token(v) {
    try {
      if (v === undefined) return localStorage.getItem(KEY) || memory;
      if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY);
    } catch (e) { /* โหมดส่วนตัว */ }
    if (v === undefined) return memory;
    memory = v;
  }
  async function post(body) {
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 45000);
    try {
      // text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight ซึ่ง Apps Script ไม่รองรับ
      var res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl.signal });
      if (!res.ok) throw new Error('auth ' + res.status);
      return await res.json();
    } finally { clearTimeout(timer); }
  }

  var css = '#au{position:fixed;inset:0;z-index:9000;overflow:auto;display:flex;padding:20px 14px;box-sizing:border-box;font-family:"Noto Sans Thai",sans-serif;' +
    'background:radial-gradient(circle at 12% 12%,#DBEAFE 0,transparent 42%),radial-gradient(circle at 88% 86%,#CCFBF1 0,transparent 46%),#F5F9FD}' +
    '#au.over{background:rgba(15,23,42,.55)}' +
    '#au .au-card{width:min(440px,100%);margin:auto;background:#fff;border-radius:22px;border:1px solid #E2E8F0;box-shadow:0 24px 60px rgba(30,58,138,.18);overflow:hidden}' +
    '#au .au-head{background:linear-gradient(135deg,#2563EB,#0EA5E9 55%,#14B8A6);color:#fff;text-align:center;padding:22px 22px 18px}' +
    '#au .au-head i{font-size:1.6rem;width:56px;height:56px;border-radius:16px;background:rgba(255,255,255,.18);display:inline-grid;place-items:center}' +
    '#au h2{margin:10px 0 2px;font-size:1.2rem;line-height:1.45}#au .au-head small{display:block;opacity:.92;font-size:.82rem}' +
    '#au form{padding:18px 24px 6px}#au label{display:block;font-size:.85rem;font-weight:700;color:#334155;margin-bottom:10px}' +
    '#au input{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:10px 12px;border:1px solid #CBD5E1;border-radius:10px;font:inherit;font-weight:400}' +
    '#au input:focus{outline:3px solid #BFDBFE;border-color:#3B82F6}' +
    '#au .au-go{width:100%;border:0;border-radius:11px;padding:12px;margin-top:4px;cursor:pointer;font:700 1rem "Noto Sans Thai",sans-serif;color:#fff;background:linear-gradient(90deg,#2563EB,#14B8A6)}' +
    '#au .au-go:disabled{opacity:.6;cursor:wait}#au .au-hint{font-size:.78rem;color:#64748B;margin:-4px 0 10px}' +
    '#au .au-msg{margin:0 24px;padding:9px 12px;border-radius:10px;font-size:.86rem;background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA}' +
    '#au .au-msg.good{background:#ECFDF5;color:#047857;border-color:#A7F3D0}#au .au-msg:empty{display:none}' +
    '#au .au-links{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 18px;padding:12px 20px}' +
    '#au .au-links button,#au .au-links a{background:none;border:0;padding:4px;cursor:pointer;font:600 .86rem "Noto Sans Thai",sans-serif;color:#2563EB;text-decoration:underline}' +
    '#au .au-qr{text-align:center;margin:0 0 8px}#au .au-qr img{width:190px;height:190px;image-rendering:pixelated;border:1px solid #E2E8F0;border-radius:10px}' +
    '#au .au-secret{font-size:.9rem;font-weight:700;color:#0F172A;overflow-wrap:anywhere}#au .au-open{color:#2563EB}' +
    '#au .au-foot{margin:0;padding:11px 18px;border-top:1px solid #EEF2F7;background:#F8FAFC;text-align:center;font-size:.76rem;color:#64748B}';

  var RULE = 'ยาว 8 ตัวขึ้นไป มีตัวอักษรอังกฤษตัวใหญ่อย่างน้อย 1 ตัว ตัวเล็กอย่างน้อย 1 ตัว และตัวเลขอย่างน้อย 6 ตัว';
  var PASS = 'type="password" minlength="8" maxlength="64" required pattern="(?=.*[A-Z])(?=.*[a-z])(?=(?:[^0-9]*[0-9]){6})[A-Za-z0-9]{8,64}"';
  function input(name, label, attrs) { return '<label>' + label + '<input name="' + name + '" ' + attrs + '></label>'; }
  var newPass = function (label) { return input('password', label, PASS + ' autocomplete="new-password"') + '<div class="au-hint">' + RULE + '</div>' + input('again', 'ยืนยันรหัสผ่าน', PASS + ' autocomplete="new-password"'); };
  var email = input('email', 'อีเมล', 'type="email" maxlength="254" required autocomplete="username"');
  var CODE = input('code', 'รหัส 6 หลัก', 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code"');
  var PASSWORD = input('password', 'รหัสผ่าน', 'type="password" maxlength="64" required autocomplete="current-password"');
  var VIEWS = {
    login: { title: 'เข้าสู่ระบบ', go: 'เข้าสู่ระบบ', fields: email + input('password', 'รหัสผ่าน', 'type="password" maxlength="64" required autocomplete="current-password"'), links: [['register', 'ลงทะเบียน'], ['forgot', 'ลืมรหัสผ่าน']] },
    register: { title: 'ลงทะเบียน', go: 'ส่งคำขอลงทะเบียน', links: [['login', 'กลับไปเข้าสู่ระบบ']],
      fields: input('first', 'ชื่อ', 'maxlength="100" required autocomplete="given-name"') + input('last', 'สกุล', 'maxlength="100" required autocomplete="family-name"') +
        input('position', 'ตำแหน่ง', 'maxlength="100" required') + input('org', 'หน่วยงาน', 'maxlength="100" required') + email + newPass('รหัสผ่าน') +
        '<div class="au-hint">ผู้ดูแลต้องอนุมัติก่อนจึงเข้าใช้ได้ ข้อมูลนี้ใช้เพื่อยืนยันสิทธิ์การเข้าใช้เท่านั้น</div>' },
    forgot: { title: 'ลืมรหัสผ่าน', go: 'ส่งลิงก์ทางอีเมล', fields: email, links: [['login', 'กลับไปเข้าสู่ระบบ']] },
    reset: { title: 'ตั้งรหัสผ่านใหม่', go: 'บันทึกรหัสผ่านใหม่', fields: newPass('รหัสผ่านใหม่'), links: [['login', 'กลับไปเข้าสู่ระบบ']] },
    change: { title: 'เปลี่ยนรหัสผ่าน', go: 'เปลี่ยนรหัสผ่าน', links: [['close', 'ปิดหน้าต่าง']],
      fields: input('oldPassword', 'รหัสผ่านเดิม', 'type="password" maxlength="64" required autocomplete="current-password"') + newPass('รหัสผ่านใหม่') },
    totp: { title: 'ยืนยันตัวตนขั้นที่ 2', go: 'ยืนยันรหัส', fields: CODE + '<div class="au-hint">ทำมือถือหาย ให้ติดต่อผู้ดูแลระบบเพื่อรีเซ็ต</div>', links: [['login', 'กลับไปเข้าสู่ระบบ']] },
    setup: { title: 'ตั้งค่า Google Authenticator', go: 'ยืนยันรหัส', links: [['login', 'กลับไปเข้าสู่ระบบ']],
      fields: '<div class="au-hint">1. เปิดแอป Google Authenticator กด + แล้วสแกน QR นี้<br>2. กรอกรหัส 6 หลักที่แอปแสดง</div>' +
        '<div class="au-qr"></div><div class="au-hint">สแกนไม่ได้ ให้พิมพ์รหัสตั้งค่านี้ในแอป (แบบตามเวลา)<br><code class="au-secret"></code><br><a class="au-open">หรือแตะเพื่อเปิดในแอปบนมือถือเครื่องนี้</a></div>' + CODE },
    totpOn: { title: 'เปิดยืนยันตัวตน 2 ชั้น', go: 'เริ่มตั้งค่า', fields: PASSWORD + '<div class="au-hint">เข้าสู่ระบบครั้งต่อไปจะต้องกรอกรหัส 6 หลักจากมือถือด้วย</div>', links: [['close', 'ปิดหน้าต่าง']] },
    totpOff: { title: 'ปิดยืนยันตัวตน 2 ชั้น', go: 'ปิดการยืนยัน 2 ชั้น', fields: '<div class="au-hint">ตอนนี้เปิดใช้อยู่</div>' + PASSWORD + CODE, links: [['close', 'ปิดหน้าต่าง']] }
  };

  var box = null, waiting = null, resetToken = '', entry = null, pending = null;
  var LOGGED_IN = { change: 1, totpOn: 1, totpOff: 1 };
  var here = (me && me.src) || '';
  /** QR วาดในเครื่อง ไม่ส่งรหัสลับออกไปบริการภายนอก */
  function drawQr(uri) {
    var spot = box && box.querySelector('.au-qr');
    if (!spot) return;
    function draw() {
      var q = window.qrcode(0, 'M'); q.addData(uri); q.make();
      var img = document.createElement('img'); img.src = q.createDataURL(5, 8); img.alt = 'QR สำหรับ Google Authenticator';
      spot.textContent = ''; spot.appendChild(img);
    }
    if (window.qrcode) return draw();
    var tag = document.createElement('script');
    tag.src = here.replace(/auth\.js(\?.*)?$/, 'qrcode.js$1'); tag.onload = draw;
    tag.onerror = function () { spot.textContent = 'โหลด QR ไม่ได้ ใช้รหัสตั้งค่าด้านล่างแทน'; };
    document.head.appendChild(tag);
  }
  function close() { if (box) { box.remove(); box = null; } }
  function show(name, message, good, setup) {
    var v = VIEWS[name];
    if (!document.getElementById('au-css')) { var st = document.createElement('style'); st.id = 'au-css'; st.textContent = css; document.head.appendChild(st); }
    close();
    box = document.createElement('div'); box.id = 'au'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', v.title);
    if (name === 'login') pending = null;
    var over = LOGGED_IN[name] || (name === 'setup' && pending && pending.mode === 'enable');
    if (over) box.className = 'over';
    box.innerHTML = '<div class="au-card"><div class="au-head"><i class="fa-solid fa-heart-pulse"></i><h2>' + v.title + '</h2><small class="au-sys"></small></div>' +
      '<form>' + v.fields + '<button class="au-go" type="submit">' + v.go + '</button></form><p class="au-msg" role="status"></p><div class="au-links"></div><p class="au-foot"></p></div>';
    box.querySelector('.au-sys').textContent = info('title');
    box.querySelector('.au-foot').textContent = info('credit');
    var links = box.querySelector('.au-links');
    (over ? [['close', 'ปิดหน้าต่าง']] : v.links).forEach(function (l) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = l[1]; b.dataset.go = l[0];
      b.onclick = function () { if (l[0] === 'close') close(); else show(l[0]); };
      links.appendChild(b);
    });
    var members = attr('members') || cfg.adminUrl || '';
    if (name === 'login' && /^https:\/\//.test(members)) {
      var a = document.createElement('a'); a.href = members; a.textContent = 'ผู้ดูแลระบบเข้าด้วย Gmail'; a.rel = 'noopener'; links.appendChild(a);
    }
    say(message, good);
    if (setup) {
      box.querySelector('.au-secret').textContent = setup.secret.replace(/(.{4})/g, '$1 ').trim();
      if (/^otpauth:\/\//.test(setup.uri)) box.querySelector('.au-open').href = setup.uri;
      drawQr(setup.uri);
    }
    box.querySelector('form').onsubmit = function (e) { e.preventDefault(); submit(name, e.target); };
    document.body.appendChild(box);
    var first = box.querySelector('input'); if (first) first.focus();
  }
  function say(message, good) { var p = box.querySelector('.au-msg'); p.textContent = message || ''; p.className = 'au-msg' + (good ? ' good' : ''); }

  async function submit(name, form) {
    var q = { action: name, site: SITE_ID }, btn = form.querySelector('.au-go');
    new FormData(form).forEach(function (v, k) { q[k] = v; });
    if ('again' in q) { if (q.again !== q.password) return say('รหัสผ่านทั้งสองช่องไม่ตรงกัน'); delete q.again; }
    if (name === 'reset') q.token = resetToken;
    if (name === 'totp' || name === 'setup') {
      if (pending && pending.mode === 'login') { q.action = 'login'; q.email = pending.email; q.password = pending.password; }
      else { q.action = 'totpEnable'; q.session = token(); }
    }
    if (name === 'totpOn') q.action = 'totpStart';
    if (name === 'totpOff') q.action = 'totpDisable';
    if (LOGGED_IN[name]) q.session = token();
    btn.disabled = true; say('กำลังดำเนินการ…', true);
    var r;
    try { r = await post(q); } catch (e) { btn.disabled = false; return say('ติดต่อระบบสมาชิกไม่ได้ กรุณาลองใหม่'); }
    btn.disabled = false;
    if (q.session && r.auth === false) { token(''); location.reload(); return; }
    if (q.action === 'login') {
      var step = r.need === 'setup' ? 'setup' : r.need === 'totp' ? 'totp' : '';
      if (step) {
        if (name === step) return say(r.message, !q.code);
        pending = { mode: 'login', email: q.email, password: q.password };
        return show(step, r.message, !q.code, step === 'setup' ? r : null);
      }
      if (!r.ok) return say(r.message);
      pending = null; token(r.session); close(); if (waiting) { waiting(); waiting = null; } return;
    }
    if (!r.ok) return say(r.message);
    if (q.action === 'totpStart') { pending = { mode: 'enable' }; return show('setup', '', false, r); }
    if (q.action === 'totpEnable' || q.action === 'totpDisable') { pending = null; hasTotp = q.action === 'totpEnable'; show(hasTotp ? 'totpOff' : 'totpOn', r.message, true); return; }
    if (name === 'register' || name === 'reset') { if (name === 'reset') { token(''); resetToken = ''; } return show('login', r.message, true); }
    form.reset(); say(r.message, true);
  }

  /* ลิงก์จากอีเมล (#reset=) และจากหน้าผู้ดูแล (#admin=) อ่านแล้วลบออกจากแถบที่อยู่ทันที */
  function readHash() {
    var m = /^#(reset|admin)=([A-Za-z0-9]+)$/.exec(location.hash);
    if (!m) return false;
    history.replaceState(null, '', location.pathname + location.search);
    if (m[1] === 'reset') resetToken = m[2];
    else entry = post({ action: 'enter', code: m[2] }).then(function (r) { if (r.ok) token(r.session); }).catch(function (e) { console.warn(e.message); });
    return true;
  }
  readHash();
  addEventListener('hashchange', function () { if (readHash()) { if (resetToken) show('reset'); else location.reload(); } });

  var hasTotp = false;
  function buttons(admin, totp) {
    hasTotp = !!totp;
    if (document.getElementById('au-out')) return;
    var bar = document.querySelector(attr('toolbar') || '.toolbar');
    if (!bar) { bar = document.createElement('div'); bar.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:8000;display:flex;gap:8px'; document.body.appendChild(bar); }
    function add(id, icon, text, onClick) {
      var b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'btn btn-soft';
      b.innerHTML = '<i class="fa-solid ' + icon + '"></i> '; b.appendChild(document.createTextNode(text)); b.onclick = onClick; bar.appendChild(b);
    }
    if (!admin) {
      add('au-change', 'fa-key', 'เปลี่ยนรหัสผ่าน', function () { show('change'); });
      add('au-2fa', 'fa-mobile-screen', 'ยืนยันตัวตน 2 ชั้น', function () { show(hasTotp ? 'totpOff' : 'totpOn'); });
    }
    add('au-out', 'fa-right-from-bracket', 'ออกจากระบบ', async function () {
      try { await post({ action: 'logout', session: token() }); } catch (e) { console.warn(e.message); }
      token(''); location.reload();
    });
  }

  function signIn(view, message) {
    return new Promise(function (resolve) { waiting = resolve; show(view, message); });
  }
  /** ข้อมูลของ Dashboard สำหรับผู้ที่ล็อกอินแล้ว (รอจนกว่าจะล็อกอินสำเร็จ) */
  async function data() {
    await window.MSEntry;
    if (entry) { await entry; entry = null; }
    for (;;) {
      if (resetToken) await signIn('reset');
      if (!token()) await signIn('login');
      var r = await post({ action: 'data', session: token() });
      if (r.ok) { close(); buttons(r.admin, r.totp); return r; }
      if (r.auth !== false) throw new Error(r.message);
      token('');
    }
  }
  /** ต้องล็อกอินไหม: โหมดทดลอง ลิงก์ตั้งรหัสใหม่ หรือหลังบ้านตั้งบังคับไว้ */
  async function required() {
    if (TEST || resetToken) return true;
    var s = window.MSStatus ? await window.MSStatus : null;
    return !!(s && s.login_required === true);
  }
  /** กั้นหน้าจนกว่าจะล็อกอิน (ไม่ดึงข้อมูล) สำหรับเว็บที่ดึงข้อมูลเอง */
  async function ensure() {
    await window.MSEntry;
    for (;;) {
      if (resetToken) await signIn('reset');
      if (!token()) await signIn('login');
      var r;
      try { r = await post({ action: 'whoami', session: token() }); } catch (e) { await signIn('login', 'ติดต่อระบบสมาชิกไม่ได้ กรุณาลองใหม่'); continue; }
      if (r.ok) { close(); buttons(r.admin, r.totp); return; }
      token('');
    }
  }
  if (me && me.hasAttribute('data-auto')) {
    var start = function () { required().then(function (yes) { if (yes) ensure(); }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
  return { data: data, required: required, ensure: ensure };
})();
