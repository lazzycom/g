const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); try { tg.setHeaderColor('#050a18'); tg.setBackgroundColor('#050a18'); } catch (e) {} }
const H = tg?.HapticFeedback;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = c => '$' + (c / 100).toFixed(2);
const S = { name: '', cases: [], balance: 0, free_in: 0, spins: 0, tab: 'cases', inv: [], busy: false };

async function api(path, body = {}) {
  const r = await fetch('/api/' + path, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Init-Data': tg?.initData || '' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.detail || 'Ошибка сети');
  return d;
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); }
function setState(d) { for (const k of ['balance', 'free_in', 'spins']) if (k in d) S[k] = d[k]; renderBalance(); }

function renderBalance() {
  const el = $('#bal'), t = money(S.balance);
  if (el.dataset.len !== String(t.length)) {
    el.innerHTML = [...t].map(ch => /\d/.test(ch)
      ? `<span class="dg"><i>${[0,1,2,3,4,5,6,7,8,9].map(d => `<b>${d}</b>`).join('')}</i></span>` : `<span>${ch}</span>`).join('');
    el.dataset.len = t.length;
  }
  [...t].forEach((ch, i) => { if (/\d/.test(ch)) el.children[i].firstChild.style.transform = `translateY(${-ch * 10}%)`; });
}

const STC = { st_s: '#cfd8e6', st_g: '#ffc23d', st_p: '#7de7ff', st_m: '#ff3d5a' };
const TIER = { free: '#ffc23d', chapaevv: '#3da5ff', starter: '#4ea1ff', gold: '#ffc23d', royal: '#a45cff', mythic: '#ff3d5a' };
const chestSvg = (c, s = 88) => `<svg class="chest" width="${s}" height="${s}" viewBox="0 0 96 96"><defs><linearGradient id="g${c.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="#0a1026"/></linearGradient></defs><ellipse cx="48" cy="87" rx="34" ry="5" fill="${c}" opacity=".35"/><path d="M14 44h68v36a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z" fill="url(#g${c.slice(1)})" stroke="${c}" stroke-width="2"/><path d="M28 44v38M68 44v38" stroke="${c}" stroke-width="3" opacity=".55"/><path d="M12 44V32a14 14 0 0 1 14-14h44a14 14 0 0 1 14 14v12z" fill="#0c1430" stroke="${c}" stroke-width="2.5"/><path d="M22 27h52" stroke="#fff" stroke-opacity=".3" stroke-width="2.5" stroke-linecap="round"/><rect x="12" y="40" width="72" height="8" fill="${c}"/><rect x="40" y="37" width="16" height="19" rx="3" fill="#fff" stroke="${c}" stroke-width="2"/><circle cx="48" cy="46" r="2.6" fill="#0a1026"/></svg>`;
const DEFF_SVG = `<svg class="ico" viewBox="0 0 48 48"><defs><linearGradient id="gg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#ff3d5a"/></linearGradient></defs><polygon points="24,3 30,17 45,18 34,28 37,43 24,35 11,43 14,28 3,18 18,17" fill="url(#gg)" stroke="#fff6" stroke-width="1"/><circle cx="24" cy="24" r="8" fill="#000a"/><text x="24" y="28" text-anchor="middle" font-size="11" font-weight="900" fill="#ffe27a" font-family="Unbounded">Д</text></svg>`;
const isDeff = p => p.key.startsWith('deff');
const svg = (b, st) => `<svg class="ico" viewBox="0 0 48 48"${st ? ` style="color:${st}"` : ''}>${b}</svg>`;
function icon(p) {
  if (isDeff(p)) return '<img class="ico pimg" src="/static/img/gcoin.png" alt="">';
  if (['dice', 'pawn', 'chips', 'crown'].includes(p.key)) return `<img class="ico pimg" src="/static/img/${p.key}.png" alt="">`;
  if (p.kind === 'none') return svg('<circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="18" cy="20" r="2" fill="currentColor"/><circle cx="30" cy="20" r="2" fill="currentColor"/><path d="M16 33q8-9 16 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>');
  if (p.key in STC) return svg('<path d="M15 3l9 16 9-16" fill="none" stroke="currentColor" stroke-width="4" opacity=".6"/><circle cx="24" cy="30" r="13" fill="currentColor"/><circle cx="24" cy="30" r="8.5" fill="none" stroke="#0a1026" stroke-width="2.5" opacity=".5"/><path d="M24 24l2 4 4 .5-3 3 .8 4.3-3.8-2-3.8 2 .8-4.3-3-3 4-.5z" fill="#0a1026" opacity=".7"/>', STC[p.key]);
  if (p.key === 'bonus') return svg('<path d="M24 4l17 10v20L24 44 7 34V14z" fill="currentColor" fill-opacity=".2" stroke="currentColor" stroke-width="3"/><text x="24" y="29" text-anchor="middle" font-size="14" font-weight="800" fill="currentColor" font-family="Unbounded">x2</text>');
  return svg('<rect x="3" y="12" width="42" height="24" rx="4" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="3"/><circle cx="24" cy="24" r="7" fill="currentColor"/><text x="24" y="28" text-anchor="middle" font-size="10" font-weight="800" fill="#07101f" font-family="Unbounded">$</text><circle cx="9" cy="24" r="2" fill="currentColor"/><circle cx="39" cy="24" r="2" fill="currentColor"/>');
}
const pcard = (p, extra = '') => `<div class="pc r-${p.rarity} ${isDeff(p) ? 'deff' : ''}">${extra}${icon(p)}<span>${esc(p.name)}</span><em>${p.kind === 'none' ? '&nbsp;' : money(p.value)}</em></div>`;
function flash(p) { const f = document.createElement('div'); f.className = 'flash'; f.style.setProperty('--rc', `var(--rc-${p.rarity})`); document.body.appendChild(f); setTimeout(() => f.remove(), 900); }
const fmtT = s => [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':');

/* ---------- Модальные окна ---------- */
function modal(html, center = false) {
  const m = $('#modal'); m.className = 'overlay' + (center ? ' center' : '');
  m.innerHTML = `<div class="sheet">${html}</div>`;
  m.onclick = e => { if (e.target === m && !S.busy) closeModal(); };
  return m;
}
function closeModal() { if (S.busy) return; $('#modal').className = 'overlay hidden'; $('#modal').innerHTML = ''; }

/* ---------- Пополнение ---------- */
function openTopup() {
  let amount = 100, method = 'crypto';
  const m = modal(`<h3>Пополнить баланс<button class="x" id="cl">✕</button></h3>
    <div class="chips">${[50, 100, 500, 1000].map(a => `<button class="chip ${a === 100 ? 'on' : ''}" data-a="${a}">$${a}</button>`).join('')}</div>
    <input class="inp" id="cust" type="number" inputmode="decimal" min="1" placeholder="Своя сумма, $">
    <div class="methods">
      <button class="chip on" data-m="crypto"><div>💎</div>Crypto / TON</button>
      <button class="chip" data-m="card"><div>💳</div>Карта</button>
      <button class="chip" data-m="stars"><div>⭐</div>Telegram Stars</button></div>
    <button class="btn full" id="pay">Пополнить $100</button>`);
  const pay = m.querySelector('#pay'), cust = m.querySelector('#cust');
  m.querySelector('#cl').onclick = closeModal;
  m.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
    m.querySelectorAll('[data-a]').forEach(x => x.classList.remove('on')); b.classList.add('on');
    amount = +b.dataset.a; cust.value = ''; pay.textContent = `Пополнить $${amount}`; H?.selectionChanged();
  });
  cust.oninput = () => { m.querySelectorAll('[data-a]').forEach(x => x.classList.remove('on')); amount = parseFloat(cust.value) || 0; pay.textContent = `Пополнить $${amount || 0}`; };
  m.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    m.querySelectorAll('[data-m]').forEach(x => x.classList.remove('on')); b.classList.add('on'); method = b.dataset.m; H?.selectionChanged();
  });
  pay.onclick = async () => {
    if (amount < 1) return toast('Минимальная сумма — $1');
    pay.disabled = true; pay.textContent = 'Обработка…';
    try {
      await new Promise(r => setTimeout(r, 900));
      const d = await api('topup', { amount, method });
      m.querySelector('.sheet').innerHTML = `<div class="ok"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/><path d="M30 52l14 14 27-30"/></svg><h3 style="justify-content:center;margin-top:14px">Баланс пополнен</h3></div>`;
      H?.notificationOccurred('success'); setState(d);
      setTimeout(closeModal, 1500);
    } catch (e) { toast(e.message); pay.disabled = false; pay.textContent = `Пополнить $${amount}`; }
  };
}

/* ---------- Экраны ---------- */
function render() {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  const v = $('#view');
  if (S.tab === 'cases') {
    const free = S.cases.find(c => c.id === 'free'), paid = S.cases.filter(c => c.id !== 'free');
    v.innerHTML = `<div class="fr"><div class="rays"></div><img src="/static/logo.png" alt=""><div class="fc"><h1>Бесплатный<br>кейс</h1><small id="freeS"></small><button class="btn gold" id="freeB"></button></div></div>
      <h2>Платные кейсы</h2><div class="list">${paid.map(c => { const mx = Math.max(...c.prizes.map(p => p.value)); const fe = c.id === 'chapaevv'; return `<button class="cs${fe ? ' feat' : ''}" data-c="${c.id}" style="--t:${TIER[c.id]}">${fe ? '<img class="cart" src="/static/logo.png" alt="">' : chestSvg(TIER[c.id], 84)}<div class="ci">${fe ? '<em class="tag">Фирменный</em>' : ''}<b>${esc(c.name)}</b><small>Дроп до ${money(mx)}</small></div><span class="price">${money(c.price)}</span></button>`; }).join('')}</div>`;
    v.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { H?.selectionChanged(); openCase(b.dataset.c); });
    $('#freeB').onclick = () => openCase('free'); tickFree();
  } else if (S.tab === 'inv') {
    v.innerHTML = `<h2>Инвентарь</h2><div id="invL" class="list"><div class="empty">Загрузка…</div></div>`; loadInv();
  } else {
    v.innerHTML = `<div class="prof glass"><img class="ava" src="${$('#ava').src}" alt=""><h1 style="font-size:20px">${esc(S.name)}</h1>
      <div class="stats"><div><b>${money(S.balance)}</b><small>Баланс</small></div><div><b>${S.spins}</b><small>Открытий</small></div><div><b>${S.inv.length || '—'}</b><small>Предметов</small></div></div>
      <button class="btn full" style="margin-top:16px" id="pp">+ Пополнить баланс</button></div>`;
    $('#pp').onclick = openTopup; api('inventory').then(d => { S.inv = d.items; const n = v.querySelectorAll('.stats b')[2]; if (n) n.textContent = d.items.length; }).catch(() => {});
  }
}
function tickFree() {
  const s = $('#freeS'), b = $('#freeB'); if (!s) return;
  if (S.free_in > 0) { s.textContent = 'Следующий через ' + fmtT(S.free_in); b.textContent = 'Использовано'; b.disabled = true; }
  else { s.textContent = 'Доступно 1 шт.'; b.textContent = 'Открыть бесплатно'; b.disabled = false; }
}
setInterval(() => { if (S.free_in > 0) { S.free_in--; tickFree(); if (S.free_in === 0 && S.tab === 'cases') render(); } }, 1000);

async function loadInv() {
  try {
    const d = await api('inventory'); S.inv = d.items; const l = $('#invL'); if (!l) return;
    if (!d.items.length) { l.innerHTML = `<div class="empty">Здесь пока пусто.<br>Открой кейс — выигранные предметы появятся тут.</div>`; return; }
    l.innerHTML = d.items.map(p => `<div class="item glass">${pcard(p)}<div class="t"><b>${esc(p.name)}</b><small>Стоимость ${money(p.value)}</small></div><button class="btn mini" data-s="${p.inv_id}">Продать</button></div>`).join('');
    l.querySelectorAll('[data-s]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { setState(await api('sell', { inv_id: +b.dataset.s })); H?.notificationOccurred('success'); loadInv(); } catch (e) { toast(e.message); b.disabled = false; }
    });
  } catch (e) { toast(e.message); }
}

/* ---------- Кейс и рулетка ---------- */
const STEP = 118, N = 56, WIN = 48;
function openCase(id) {
  const c = S.cases.find(x => x.id === id), isFree = id === 'free';
  const m = modal(`<h3>${esc(c.name)}<button class="x" id="cl">✕</button></h3>
    <div class="stage">${id === 'chapaevv' ? '<img class="cart big" src="/static/logo.png" alt="">' : chestSvg(TIER[id], 96)}</div><div class="win"><div class="ptr"></div><div class="track" id="trk"></div></div>
    <div class="drops">${c.prizes.map(p => pcard(p, `<i>${p.chance}%</i>`)).join('')}</div>
    <button class="btn full ${isFree ? 'gold' : ''}" id="go"></button>`);
  const go = m.querySelector('#go'), trk = m.querySelector('#trk');
  const label = () => { go.textContent = isFree ? 'Открыть бесплатно' : `Открыть за ${money(c.price)}`; };
  label();
  trk.innerHTML = Array.from({ length: 14 }, () => pcard(c.prizes[Math.floor(Math.random() * c.prizes.length)])).join('');
  m.querySelector('#cl').onclick = closeModal;
  go.onclick = async () => {
    if (S.busy) return; S.busy = true; go.disabled = true; H?.impactOccurred('medium'); m.querySelector('.stage').firstElementChild.classList.add('shake');
    let d;
    try { d = await api('open', { case_id: id }); }
    catch (e) { S.busy = false; go.disabled = false; toast(e.message); if (/Недостаточно/.test(e.message)) { closeModal(); openTopup(); } return; }
    const cards = Array.from({ length: N }, (_, i) => i === WIN ? d.prize : c.prizes[Math.floor(Math.random() * c.prizes.length)]);
    trk.style.transition = 'none'; trk.style.transform = 'translateX(0)'; trk.innerHTML = cards.map(p => pcard(p)).join('');
    void trk.offsetWidth;
    const vw = trk.parentElement.clientWidth, jitter = Math.random() * 70 - 35;
    const target = WIN * STEP + 55 + jitter - vw / 2;
    trk.style.transition = 'transform 6.2s cubic-bezier(.08,.6,.12,1)'; trk.style.transform = `translateX(${-target}px)`;
    let last = -1, running = true;
    const loop = () => {
      if (!running) return;
      const x = new DOMMatrixReadOnly(getComputedStyle(trk).transform).m41, idx = Math.floor((-x + vw / 2) / STEP);
      if (idx !== last) { last = idx; H?.impactOccurred('light'); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    setTimeout(() => {
      running = false; m.querySelector('.stage').firstElementChild.classList.remove('shake');
      trk.classList.add('done'); trk.children[WIN].classList.add('hit');
      H?.notificationOccurred(d.prize.kind === 'none' ? 'warning' : 'success');
      setState(d);
      setTimeout(() => { S.busy = false; showResult(d); }, 1100);
    }, 6400);
  };
}

function showResult(d) {
  const p = d.prize, lose = p.kind === 'none';
  const m = modal(`<div class="res ${lose ? 'lose' : ''}" style="--rc:var(--rc-${p.rarity})"><div class="rays"></div>
    <h3 style="justify-content:center">${lose ? 'В другой раз повезёт' : isDeff(p) ? 'Эпичный выигрыш!' : 'Вы выиграли'}</h3>
    ${pcard(p)}
    <p style="color:var(--mute);margin-bottom:16px">${lose ? 'Бесплатный кейс пуст. Новая попытка через 24 часа.' : p.kind === 'cash' ? `${money(p.value)} зачислено на баланс` : 'Предмет добавлен в инвентарь'}</p>
    <div class="row">${p.kind === 'item' ? `<button class="btn ghost" id="sell">Продать ${money(p.value)}</button>` : ''}<button class="btn" id="ok">${lose ? 'Закрыть' : 'Отлично'}</button></div></div>`, true);
  m.querySelector('#ok').onclick = () => { closeModal(); render(); };
  const sell = m.querySelector('#sell');
  if (sell) sell.onclick = async () => { sell.disabled = true; try { setState(await api('sell', { inv_id: d.inv_id })); H?.notificationOccurred('success'); closeModal(); render(); } catch (e) { toast(e.message); sell.disabled = false; } };
  flash(p); if (isDeff(p)) confetti(); else if (p.rarity === 'epic' || p.kind === 'cash' && p.value >= 20000) confetti(60);
}

/* ---------- Конфетти ---------- */
function confetti(n = 160) {
  const cv = $('#cf'), ctx = cv.getContext('2d'); cv.width = innerWidth; cv.height = innerHeight;
  const cols = ['#ffc83d', '#ff4d5e', '#3da5ff', '#fff', '#a35cff'];
  const ps = Array.from({ length: n }, () => ({ x: innerWidth / 2, y: innerHeight * .55, vx: (Math.random() - .5) * 16, vy: -Math.random() * 16 - 4, s: Math.random() * 7 + 4, c: cols[Math.floor(Math.random() * 5)], r: Math.random() * 6, vr: Math.random() * .4 - .2 }));
  let f = 0;
  (function step() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    ps.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .35; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); ctx.restore(); });
    if (++f < 150) requestAnimationFrame(step); else ctx.clearRect(0, 0, cv.width, cv.height);
  })();
}

/* ---------- Старт ---------- */
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; H?.selectionChanged(); render(); });
$('#plus').onclick = openTopup;
(async () => {
  const u = tg?.initDataUnsafe?.user;
  $('#uname').textContent = u ? (u.first_name || 'Игрок') : 'Игрок';
  $('#ava').src = u?.photo_url || 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30"><rect width="30" height="30" fill="#143a8a"/><circle cx="15" cy="11" r="5" fill="#8fb8ff"/><path d="M5 27c0-6 5-8 10-8s10 2 10 8" fill="#8fb8ff"/></svg>');
  try { const d = await api('me'); S.name = u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : d.name; S.cases = d.cases; setState(d); render(); }
  catch (e) { $('#view').innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
})();
