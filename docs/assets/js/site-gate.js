/* ประตูปิดปรับปรุงเว็บไซต์ (ไฟล์เดียวกันใช้ได้ทั้งหน้าจังหวัดและหน้าอำเภอ)
 *
 * ใส่ใน <head> โดยไม่ใช้ defer:
 *   <script src="assets/js/site-gate.js"
 *           data-status="URL ไฟล์สถานะ|URL สำรอง" data-admin="URL หน้าผู้ดูแล"
 *           data-title="ชื่อระบบ" data-credit="ข้อความผู้พัฒนา"
 *           data-auth="URL ระบบสมาชิก (เว็บแอปชุด Anyone)" data-members="URL หน้าสมาชิกของผู้ดูแล"></script>
 *
 * ผู้ดูแล: เปิดเว็บจากปุ่มในหน้าสมาชิก (#admin=รหัสใช้ครั้งเดียว) แล้วดูได้แม้ปิดปรับปรุง
 * ทุกครั้งถามเซิร์ฟเวอร์ (whoami) ว่าโทเคนยังเป็นผู้ดูแล ถามไม่ได้ = ปิดตามปกติ
 *
 * ไฟล์สถานะ: {"open": true|false, "message": "...", "updated_at": "..."}
 * บังคับล็อกอิน: ฟิลด์ "login_required": true ในไฟล์เดียวกัน (auth.js อ่านผ่าน window.MSStatus) ไม่มีฟิลด์ = ไม่บังคับ
 * ปิดเฉพาะเมื่อ open === false; อ่านไฟล์ไม่ได้และไม่เคยรู้ว่าปิด = แสดงเว็บตามปกติ
 * เป็นการซ่อนหน้าจอเท่านั้น ไม่ได้ปกป้องข้อมูล สิทธิ์เปิด/ปิดตรวจที่หลังบ้าน (GAS) ฝั่งเซิร์ฟเวอร์
 */
(function () {
  'use strict';
  var me = document.currentScript;
  var attr = function (n) { return me.getAttribute('data-' + n) || ''; };
  var urls = (attr('status') || 'data/site-status.json').split('|');
  var admin = attr('admin'), title = attr('title'), credit = attr('credit');
  var KEY = 'hc-site-gate:' + urls[0];
  var EVERY = 60000, TIMEOUT = 4000;
  var root = document.documentElement, shown = false, latest = null;
  var auth = attr('auth'), members = attr('members'), TOKEN = 'ms-v2-session';

  function token(v) {
    try {
      if (v === undefined) return localStorage.getItem(TOKEN) || '';
      if (v) localStorage.setItem(TOKEN, v); else localStorage.removeItem(TOKEN);
    } catch (e) { return ''; }
  }
  function ask(body) {
    var stop = window.AbortController ? new AbortController() : null;
    var timer = stop && setTimeout(function () { stop.abort(); }, 20000);
    // text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight ซึ่ง Apps Script ไม่รองรับ
    return fetch(auth, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: stop ? stop.signal : undefined })
      .then(function (r) { return r.json(); }).then(function (r) { clearTimeout(timer); return r; });
  }
  function isAdmin() {
    var t = token();
    if (!auth || !t) return Promise.resolve(false);
    return ask({ action: 'whoami', session: t }).then(function (r) { return !!(r && r.ok && r.admin === true); }).catch(function () { return false; });
  }
  /* ลิงก์จากหน้าสมาชิก: แลกรหัสใช้ครั้งเดียวเป็นโทเคน แล้วลบออกจากแถบที่อยู่ */
  var entry = /^#admin=([A-Za-z0-9]+)$/.exec(location.hash);
  if (auth && entry) {
    history.replaceState(null, '', location.pathname + location.search);
    window.MSEntry = ask({ action: 'enter', code: entry[1] }).then(function (r) { if (r.ok) token(r.session); }).catch(function () { /* เข้าไม่ได้ก็ใช้หน้าเว็บตามปกติ */ });
  }
  function badge() {
    if (document.getElementById('sg-badge')) return;
    var bar = document.createElement('div'); bar.id = 'sg-badge';
    bar.textContent = 'เว็บไซต์ปิดปรับปรุงอยู่ คุณเห็นเพราะเข้าในฐานะผู้ดูแล ';
    var out = document.createElement('button'); out.type = 'button'; out.textContent = 'ออกจากโหมดผู้ดูแล';
    out.onclick = function () { ask({ action: 'logout', session: token() }).catch(function () {}).then(function () { token(''); location.reload(); }); };
    bar.appendChild(out); document.body.appendChild(bar);
  }

  var css = 'html.sg-wait body{visibility:hidden}' +
    'html.sg-closed body>*:not(#sg){display:none!important}' +
    'html.sg-closed body{margin:0;padding:0;background:#EEF6FB}' +
    '#sg{position:fixed;inset:0;z-index:99999;overflow:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:28px 16px;box-sizing:border-box;' +
    'background:radial-gradient(circle at 12% 12%,#DBEAFE 0,transparent 42%),radial-gradient(circle at 88% 86%,#CCFBF1 0,transparent 46%),#F5F9FD;font-family:"Noto Sans Thai",sans-serif;text-align:center}' +
    '#sg .sg-card{width:min(640px,100%);box-sizing:border-box;background:#fff;border-radius:24px;border:1px solid #E2E8F0;box-shadow:0 24px 60px rgba(30,58,138,.14);padding:30px 28px 26px;margin:auto 0 0;position:relative;overflow:hidden}' +
    '#sg .sg-card::before{content:"";position:absolute;left:0;right:0;top:0;height:7px;background:linear-gradient(90deg,#2563EB,#06B6D4,#14B8A6)}' +
    '#sg svg{width:min(360px,100%);height:auto;display:block;margin:0 auto 8px}' +
    '#sg h1{margin:6px 0 8px;font-size:clamp(1.35rem,4.6vw,1.9rem);line-height:1.45;color:#1E3A8A;font-weight:800}' +
    '#sg p{margin:6px 0;color:#475569;font-size:1rem;line-height:1.7}' +
    '#sg .sg-name{font-weight:700;color:#0F766E}' +
    '#sg .sg-msg{margin:14px auto 4px;padding:10px 16px;border-radius:12px;background:#FFF7ED;border:1px solid #FED7AA;color:#9A3412;white-space:pre-line;overflow-wrap:anywhere}' +
    '#sg .sg-admin{display:inline-block;margin-top:18px;padding:11px 24px;border-radius:12px;background:linear-gradient(135deg,#2563EB,#0891B2);color:#fff;font-weight:700;text-decoration:none;box-shadow:0 8px 20px rgba(37,99,235,.28)}' +
    '#sg .sg-admin:hover{filter:brightness(1.08)}#sg .sg-admin:focus-visible{outline:3px solid #F59E0B;outline-offset:3px}' +
    '#sg .sg-members{display:block;margin-top:14px;font-size:.9rem;font-weight:700;color:#2563EB}' +
    '#sg-badge{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:99998;width:max-content;max-width:94vw;padding:8px 14px;border-radius:999px;background:#9A3412;color:#fff;font:600 .85rem "Noto Sans Thai",sans-serif;text-align:center;box-shadow:0 8px 20px rgba(0,0,0,.25)}' +
    '#sg-badge button{margin-left:6px;border:0;border-radius:999px;padding:3px 10px;cursor:pointer;font:inherit;background:#fff;color:#9A3412}' +
    '#sg .sg-foot{margin:0 0 auto;font-size:.82rem;color:#64748B;max-width:640px}' +
    '#sg .g1{transform-origin:86px 70px;animation:sg-spin 9s linear infinite}#sg .g2{transform-origin:286px 176px;animation:sg-spin 7s linear infinite reverse}' +
    '#sg .bar{transform-origin:118px 0;animation:sg-load 2.8s ease-in-out infinite}' +
    '@keyframes sg-spin{to{transform:rotate(360deg)}}@keyframes sg-load{0%{transform:scaleX(.08)}70%,100%{transform:scaleX(1)}}' +
    '@media (prefers-reduced-motion:reduce){#sg .g1,#sg .g2,#sg .bar{animation:none}}';

  function gear(cls, cx, cy, r, color) {
    var teeth = '';
    for (var a = 0; a < 360; a += 45) teeth += '<rect x="' + (cx - r * .2) + '" y="' + (cy - r * 1.32) + '" width="' + (r * .4) + '" height="' + (r * .5) + '" rx="3" transform="rotate(' + a + ' ' + cx + ' ' + cy + ')"/>';
    return '<g class="' + cls + '" fill="' + color + '">' + teeth + '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"/><circle cx="' + cx + '" cy="' + cy + '" r="' + (r * .42) + '" fill="#fff"/></g>';
  }
  var ART = '<svg viewBox="0 0 360 230" role="img" aria-label="ภาพประกอบ: กำลังปรับปรุงระบบ">' +
    '<defs><linearGradient id="sgG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563EB"/><stop offset="1" stop-color="#14B8A6"/></linearGradient></defs>' +
    '<ellipse cx="180" cy="212" rx="150" ry="11" fill="#E2E8F0"/>' +
    gear('g1', 86, 70, 30, '#FBBF24') + gear('g2', 286, 176, 22, '#06B6D4') +
    '<rect x="92" y="48" width="180" height="122" rx="14" fill="url(#sgG)"/><rect x="102" y="58" width="160" height="102" rx="8" fill="#fff"/>' +
    '<circle cx="114" cy="69" r="3" fill="#F87171"/><circle cx="124" cy="69" r="3" fill="#FBBF24"/><circle cx="134" cy="69" r="3" fill="#34D399"/>' +
    '<rect x="118" y="112" width="16" height="22" rx="3" fill="#93C5FD"/><rect x="140" y="96" width="16" height="38" rx="3" fill="#60A5FA"/><rect x="162" y="104" width="16" height="30" rx="3" fill="#2DD4BF"/><rect x="184" y="84" width="16" height="50" rx="3" fill="#2563EB"/>' +
    '<rect x="118" y="143" width="128" height="8" rx="4" fill="#E2E8F0"/><rect class="bar" x="118" y="143" width="128" height="8" rx="4" fill="#14B8A6"/>' +
    '<path d="M160 170h44l8 30h-60z" fill="#94A3B8"/><rect x="132" y="198" width="100" height="11" rx="5.5" fill="#64748B"/>' +
    '<g transform="translate(236 92) rotate(38)"><rect x="-8" y="6" width="16" height="66" rx="8" fill="#F97316"/><path d="M-6-22a22 22 0 0 0-8 39l14 4 14-4a22 22 0 0 0-8-39v17l-6 6-6-6z" fill="#F97316"/></g>' +
    '<path d="M46 150l8 0 5-14 8 26 6-12 9 0" fill="none" stroke="#EC4899" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';

  function add(parent, tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    parent.appendChild(e);
    return e;
  }
  function draw(state) {
    var old = document.getElementById('sg');
    if (old) old.parentNode.removeChild(old);
    var box = document.createElement('main'); box.id = 'sg';
    var card = add(box, 'div', 'sg-card');
    card.insertAdjacentHTML('beforeend', ART); // ข้อความคงที่ในไฟล์นี้เท่านั้น
    add(card, 'h1', '', 'ขออภัย เว็บไซต์อยู่ระหว่างปรับปรุง');
    if (title) add(card, 'p', 'sg-name', title);
    add(card, 'p', '', 'เรากำลังปรับปรุงระบบ กรุณากลับมาใหม่อีกครั้ง หน้านี้จะเปิดเองเมื่อพร้อมใช้งาน');
    if (state.message) add(card, 'p', 'sg-msg', String(state.message).slice(0, 300));
    if (/^https:\/\//.test(members)) {
      var m = add(card, 'a', 'sg-members', 'ผู้ดูแล: ล็อกอิน Gmail เพื่อดูเว็บระหว่างปรับปรุง');
      m.href = members; m.target = '_blank'; m.rel = 'noopener';
    }
    if (/^https:\/\//.test(admin)) {
      var a = add(card, 'a', 'sg-admin', 'สำหรับผู้ดูแลระบบ: เปิดหลังบ้าน');
      a.href = admin; a.target = '_blank'; a.rel = 'noopener';
    }
    add(box, 'p', 'sg-foot', credit);
    document.body.appendChild(box);
  }

  function ready(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  function remember(state) { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ใช้ต่อได้แม้เก็บไม่ได้ */ } }
  function recall() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }

  function get(url) {
    var stop = window.AbortController ? new AbortController() : null;
    var timer = stop && setTimeout(function () { stop.abort(); }, TIMEOUT);
    return fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(), { cache: 'no-store', signal: stop ? stop.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (s) { clearTimeout(timer); if (!s || typeof s.open !== 'boolean') throw new Error('format'); return s; });
  }
  function read(i) {
    if (i >= urls.length) return Promise.resolve(null);
    return get(urls[i]).catch(function () { return read(i + 1); });
  }

  var answer, required, tabs;
  window.MSStatus = new Promise(function (ok) { answer = ok; });
  /* ปิดทีละแท็บ: "hidden_tabs" ในไฟล์สถานะ (ดู SPEC-tabs.md) ผู้ดูแลเห็นครบทุกแท็บ */
  function hiddenTabs(s) { return s && Array.isArray(s.hidden_tabs) ? s.hidden_tabs.filter(function (x) { return typeof x === 'string'; }) : []; }
  function tabAnswer(list, adminUser, preview) {
    return { hidden: list, admin: adminUser, preview: preview, has: function (id) { return list.indexOf(id) >= 0 || list.indexOf(String(id).split('/')[0]) >= 0; } };
  }
  window.MSTabs = window.MSStatus.then(function (s) {
    var list = hiddenTabs(s);
    if (!list.length) return tabAnswer([], false, []);
    return Promise.resolve(window.MSEntry).then(isAdmin).then(function (ok) { return ok ? tabAnswer([], true, list) : tabAnswer(list, false, []); });
  });
  function apply(state, cached) {
    // ค่าบังคับล็อกอินเปลี่ยนระหว่างเปิดหน้าอยู่: โหลดใหม่ให้มีผล
    var need = !!(state && state.login_required === true);
    if (required !== undefined && state && need !== required) { location.reload(); return; }
    if (state) required = need;
    // รายการแท็บที่ปิดเปลี่ยนระหว่างเปิดหน้าอยู่: โหลดใหม่เช่นกัน
    var now = JSON.stringify(hiddenTabs(state));
    if (!cached && tabs !== undefined && state && now !== tabs) { location.reload(); return; }
    if (!cached && state) tabs = now;
    // ค่าที่จำไว้ไม่ใช้ตอบเรื่องบังคับล็อกอิน (อาจเก่า) รอค่าล่าสุดจาก check()
    if (!cached) answer(state);
    latest = state;
    if (state && state.open === false) {
      ready(function () {
        Promise.resolve(window.MSEntry).then(isAdmin).then(function (ok) {
          if (latest !== state) return; // มีสถานะใหม่กว่าเข้ามาระหว่างรอ
          if (ok) { if (shown) { location.reload(); return; } root.classList.remove('sg-wait'); badge(); return; }
          root.classList.add('sg-closed'); root.classList.remove('sg-wait');
          draw(state); shown = true;
        });
      });
    } else if (shown) {
      location.reload(); // เปิดเว็บแล้ว: โหลดใหม่ให้กราฟวาดตามขนาดจริง
    } else {
      root.classList.remove('sg-wait');
      var b = document.getElementById('sg-badge');
      if (b) b.parentNode.removeChild(b);
    }
  }
  function check() {
    read(0).then(function (state) {
      if (state) { remember(state); apply(state); }
      else if (!shown) apply(recall()); // อ่านไม่ได้: ใช้สถานะล่าสุดที่เคยรู้
    });
  }

  var style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  root.classList.add('sg-wait');
  var last = recall();
  if (last && last.open === false) { apply(last, true); required = undefined; }
  check();
  // เครือข่ายช้า ไม่ให้หน้าว่างค้าง แต่ถ้ารู้แล้วว่าปิดอยู่ ต้องรอผลตรวจผู้ดูแล ไม่เผยหน้าเว็บก่อน
  setTimeout(function () { if (!shown && !(latest && latest.open === false)) root.classList.remove('sg-wait'); }, TIMEOUT + 1000);
  setInterval(check, EVERY);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
})();
