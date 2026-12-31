'use strict';
/* ===== Game state, exploration, combat UI, inventory, town, persistence ===== */

const SAVE_KEY = 'emberdeep_save_v1';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let S;                       // persistent save
let fl = null, fs = null;    // generated floor + this hero's state on it
let seen = null;             // Uint8Array of explored cells
let cam = { x: 0, y: 0, a: 0 }, anim = null;
let combat = null, combatEnt = null, busy = false;
let mode = 'title';

/* ---------- persistence ---------- */
function load() {
  try { S = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { S = null; }
  if (!S || S.v !== 1) S = { v: 1, seed: (Math.random() * 2 ** 31) | 0, hero: null, graves: [], hall: [], sound: true, shop: null };
}
function save() {
  if (S.hero && S.hero.run && fs && seen) fs.seen = Array.from(seen).join('');
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ }
}
const H = () => S.hero;

/* ---------- sound ---------- */
let actx = null;
function sfx(name) {
  if (!S.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const P = {
      step: [[90, .05, 'triangle', .05]], bump: [[60, .08, 'square', .06]],
      hit: [[220, .08, 'sawtooth', .12], [110, .1, 'square', .1]], crit: [[330, .06, 'sawtooth', .14], [660, .12, 'square', .1]],
      hurt: [[140, .1, 'square', .14], [80, .16, 'sawtooth', .12]], spell: [[520, .08, 'sine', .14], [880, .16, 'triangle', .1]],
      coin: [[988, .06, 'square', .08], [1319, .12, 'square', .08]], heal: [[440, .1, 'sine', .12], [660, .16, 'sine', .12]],
      level: [[523, .1, 'square', .1], [659, .1, 'square', .1], [784, .1, 'square', .1], [1047, .22, 'square', .1]],
      die: [[300, .2, 'sawtooth', .14], [200, .2, 'sawtooth', .14], [100, .5, 'sawtooth', .14]],
      miss: [[300, .08, 'sine', .06]], win: [[392, .1, 'square', .1], [523, .1, 'square', .1], [784, .25, 'square', .1]],
    }[name];
    let t = actx.currentTime;
    for (const [f, d, type, v] of P) {
      const o = actx.createOscillator(), gn = actx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + d);
      gn.gain.setValueAtTime(v, t); gn.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(gn).connect(actx.destination); o.start(t); o.stop(t + d); t += d * 0.8;
    }
  } catch (e) { /* audio unavailable */ }
}

/* ---------- small UI helpers ---------- */
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  mode = id.slice(2);
}
let toastT;
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1800); }
let modalClose = null;
function modal(title, html, opts = {}) {
  $('m-title').textContent = title; $('m-body').innerHTML = html;
  $('m-close').hidden = !!opts.locked; modalClose = opts.onClose || null;
  $('modal').hidden = false; $('m-body').scrollTop = 0;
}
function closeModal() { $('modal').hidden = true; const f = modalClose; modalClose = null; if (f) f(); }
function log(t, c) {
  const l = $('log'), d = document.createElement('div'); d.textContent = t; if (c) d.className = c;
  l.appendChild(d); while (l.children.length > 5) l.removeChild(l.firstChild);
}
function float(txt, cls, x, y) {
  const d = document.createElement('div'); d.className = 'float ' + cls; d.textContent = txt;
  d.style.left = (x + rnd(-6, 6)) + '%'; d.style.top = (y + rnd(-4, 4)) + '%';
  $('floats').appendChild(d); setTimeout(() => d.remove(), 950);
}
function flash(c) { const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = c; }
function shake() { const v = $('viewport'); v.classList.remove('shake'); void v.offsetWidth; v.classList.add('shake'); }
const rarCol = it => RARITY[it.rar].color;
const itemIcon = it => BASES[it.base].icon;
function confirmBox(title, text, yes, fn) {
  modal(title, `<p>${text}</p><div class="row gap" style="margin-top:14px"><button class="btn grow" id="cf-no">Cancel</button><button class="btn gold grow" id="cf-yes">${yes}</button></div>`);
  $('cf-no').onclick = closeModal; $('cf-yes').onclick = () => { closeModal(); fn(); };
}

/* ---------- HUD ---------- */
function hud() {
  const h = H(); if (!h) return;
  const st = calcStats(h);
  h.hp = Math.min(h.hp, st.maxHp); h.mp = Math.min(h.mp, st.maxMp);
  $('h-name').textContent = `${CLASSES[h.cls].icon} ${h.name} · Lv ${h.level}`;
  $('h-gold').textContent = `🪙 ${h.gold}`;
  if (fl) $('h-floor').textContent = `F${fl.floor} · ${themeFor(fl.floor).name}`;
  $('b-hp').style.transform = `scaleX(${h.hp / st.maxHp})`; $('t-hp').textContent = `${h.hp} / ${st.maxHp}`;
  $('b-mp').style.transform = `scaleX(${h.mp / st.maxMp})`; $('t-mp').textContent = `${h.mp} / ${st.maxMp}`;
  $('b-mp').parentNode.classList.toggle('stam', h.cls === 'fighter');
  $('b-xp').style.transform = `scaleX(${h.xp / xpNeed(h.level)})`;
  const res = h.cls === 'fighter' ? '⚡' : '🔵';
  $('x-hp').textContent = `❤️ Potion ×${h.potions.hp}`; $('f-hp').textContent = `❤️ ×${h.potions.hp}`;
  $('x-mp').textContent = `${res} Tonic ×${h.potions.mp}`; $('f-mp').textContent = `${res} ×${h.potions.mp}`;
  $('pt-badge').hidden = !h.points;
}

/* ---------- title / create ---------- */
function titleScreen() {
  show('s-title');
  const h = H();
  $('btn-continue').hidden = !h;
  if (h) $('btn-continue').textContent = `Continue — ${h.name}, Lv ${h.level}`;
  $('btn-sound').textContent = S.sound ? '🔊 Sound on' : '🔇 Sound off';
  let info = '';
  if (S.graves.length) info += S.graves.map(g => `🪦 <b>${esc(g.name)}</b> (Lv ${g.level} ${CLASSES[g.cls].name}) fell on floor ${g.floor} — ${g.items.length} items wait there.`).join('<br>');
  if (S.hall.length) info += `<br>👑 Champions: ${S.hall.map(x => `<b>${esc(x.name)}</b> (Lv ${x.level})`).join(', ')}`;
  $('title-info').innerHTML = info;
  const g = $('title-cv').getContext('2d'); g.clearRect(0, 0, 256, 256);
  g.drawImage(Art.monster(Object.assign({ key: 'boss9', boss: true }, BOSSES[9])).img, 0, 0);
}

let draft;
function createScreen() {
  show('s-create');
  draft = { cls: 'fighter', add: {} };
  $('c-name').value = '';
  renderCreate();
}
function renderCreate() {
  $('c-classes').innerHTML = Object.keys(CLASSES).map(k => {
    const c = CLASSES[k];
    return `<div class="class-card ${draft.cls === k ? 'sel' : ''}" data-cls="${k}"><div class="ico">${c.icon}</div><b>${c.name}</b><span>${c.blurb}</span></div>`;
  }).join('');
  const base = CLASSES[draft.cls].base;
  const used = Object.values(draft.add).reduce((a, b) => a + b, 0);
  $('c-points').textContent = CREATE_POINTS - used;
  $('c-attrs').innerHTML = ATTRS.map(a => `<div class="attr"><span>${a.icon}</span><div><b>${a.name}</b><small>${a.desc}</small></div>
    <div class="ctl"><button class="btn" data-a="${a.k}" data-d="-1" ${draft.add[a.k] ? '' : 'disabled'}>−</button><span class="val">${base[a.k] + (draft.add[a.k] || 0)}</span>
    <button class="btn" data-a="${a.k}" data-d="1" ${used < CREATE_POINTS ? '' : 'disabled'}>+</button></div></div>`).join('');
}
function finishCreate() {
  const used = Object.values(draft.add).reduce((a, b) => a + b, 0);
  if (used < CREATE_POINTS) return toast(`Spend all ${CREATE_POINTS} points first`);
  const attrs = Object.assign({}, CLASSES[draft.cls].base);
  for (const k in draft.add) attrs[k] += draft.add[k];
  const name = $('c-name').value.trim() || pick(draft.cls === 'fighter' ? ['Brann', 'Kessa', 'Torvald', 'Ysolde'] : ['Elowen', 'Mirek', 'Sable', 'Quill']);
  S.hero = newHero(name, draft.cls, attrs);
  S.shop = null; save(); townScreen();
}

/* ---------- town ---------- */
function townScreen() {
  const h = H();
  fl = null; fs = null; seen = null;
  if (h.run) h.run.active = false;
  const st = calcStats(h); h.hp = st.maxHp; h.mp = st.maxMp;
  if (!S.shop) restock();
  save(); show('s-town');
  $('town-hero').innerHTML = `<div class="row between"><b>${CLASSES[h.cls].icon} ${esc(h.name)}</b><span class="goldtxt">🪙 ${h.gold}</span></div>
    <div class="dim small">Level ${h.level} ${CLASSES[h.cls].name} · ${h.kills} kills · deepest floor ${h.deepest}${h.won ? ' · 👑 Champion' : ''}</div>
    ${h.points ? `<div class="small goldtxt">You have ${h.points} attribute point${h.points > 1 ? 's' : ''} to spend!</div>` : ''}
    <div class="dim small">You are rested: health and ${CLASSES[h.cls].res.toLowerCase()} restored.</div>`;
  $('town-grave').innerHTML = S.graves.map(g => `<div class="grave-note">🪦 <b>${esc(g.name)}</b> lies on <b>floor ${g.floor}</b> with ${g.items.length} items and ${g.gold} gold. Reach the grave to reclaim them.</div>`).join('');
  let b = '';
  for (let f = 1; f <= MAX_FLOOR; f++) b += `<button class="btn ${h.bosses.includes(f) ? 'done' : ''}" data-floor="${f}" ${f <= h.deepest ? '' : 'disabled'}>${f <= h.deepest ? f : '🔒'}</button>`;
  $('town-floors').innerHTML = b;
}
function restock() {
  const h = H(), t = h.deepest;
  S.shop = [];
  for (let i = 0; i < 6; i++) S.shop.push(randomItem(clamp(t + rndi(-1, 0), 1, 10), h.cls, 0, 0.05));
}
const potionPrice = k => (k === 'hp' ? 18 : 14) + H().deepest * 5;

function shopModal(tab = 'buy') {
  const h = H();
  let html = `<div class="row between"><span class="dim small">The peddler eyes your purse.</span><b class="goldtxt">🪙 ${h.gold}</b></div>
    <div class="tabs" style="margin-top:8px"><button class="btn ${tab === 'buy' ? 'on' : ''}" data-shoptab="buy">Buy</button><button class="btn ${tab === 'sell' ? 'on' : ''}" data-shoptab="sell">Sell (${h.inv.length})</button></div>`;
  if (tab === 'buy') {
    for (const k of ['hp', 'mp']) {
      const p = potionPrice(k);
      html += `<div class="item"><div class="ico">${k === 'hp' ? '❤️' : (h.cls === 'fighter' ? '⚡' : '🔵')}</div><div><div class="nm">${k === 'hp' ? 'Health Potion' : CLASSES[h.cls].res + ' Tonic'}</div><div class="sub">${k === 'hp' ? 'Restores 45% health, cures poison' : 'Restores 60% ' + CLASSES[h.cls].res.toLowerCase()} · you have ${h.potions[k]}</div></div>
        <button class="btn small gold" data-buypot="${k}" ${h.gold >= p ? '' : 'disabled'}>🪙 ${p}</button></div>`;
    }
    html += S.shop.map((it, i) => itemRow(it, { price: it.value * 3, buy: i })).join('') || '<p class="dim center">Sold out. New stock arrives after your next delve.</p>';
  } else {
    html += h.inv.length ? h.inv.map(it => itemRow(it, { sell: true })).join('') : '<p class="dim center">Nothing to sell.</p>';
    const junk = h.inv.filter(it => it.cls !== 'any' && it.cls !== h.cls);
    if (junk.length) html += `<button class="btn grow" style="width:100%" id="sell-junk">Sell ${junk.length} item(s) your class cannot use</button>`;
  }
  modal('Peddler', html);
}

/* ---------- item rows & hero sheet ---------- */
let openItem = null, heroTab = 'stats';
function compare(it) {
  const h = H(), cur = h.equip[it.slot];
  if (!cur || cur.id === it.id) return '';
  const keys = new Set(['dmg', 'pow', 'def', 'hp', 'mp', ...Object.keys(it.mods), ...Object.keys(cur.mods)]);
  const val = (x, k) => (x[k] || 0) + (x.mods[k] || 0);
  const out = [];
  for (const k of keys) {
    const va = val(it, k), vb = val(cur, k);
    if (va !== vb) out.push(`<span class="${va > vb ? 'up' : 'down'}">${va > vb ? '▲' : '▼'}${Math.abs(va - vb)} ${STAT_LABEL[k] || AFFIX[k].name}</span>`);
  }
  return out.length ? `<div class="small">vs equipped: ${out.join(' ')}</div>` : '';
}
function itemRow(it, o = {}) {
  const h = H(), usable = it.cls === 'any' || it.cls === h.cls;
  const isOpen = openItem === it.id;
  let more = '';
  if (isOpen) {
    let btns = '';
    if (o.buy != null) btns = `<button class="btn gold grow" data-buy="${o.buy}" ${h.gold >= o.price ? '' : 'disabled'}>Buy for 🪙 ${o.price}</button>`;
    else if (o.sell) btns = `<button class="btn gold grow" data-sell="${it.id}">Sell for 🪙 ${it.value}</button>`;
    else if (o.equipped) btns = `<button class="btn grow" data-unequip="${it.slot}">Unequip</button>`;
    else btns = (usable ? `<button class="btn gold grow" data-equip="${it.id}">Equip</button>` : '') + `<button class="btn" data-drop="${it.id}">${mode === 'town' ? 'Sell 🪙 ' + it.value : 'Discard'}</button>`;
    more = `<div class="more">${itemLines(it).map(esc).join(' · ') || 'No bonuses'}${o.equipped ? '' : compare(it)}
      ${usable ? '' : `<div class="down small">Only a ${CLASSES[it.cls].name} can use this.</div>`}<div class="row gap">${btns}</div></div>`;
  }
  return `<div class="item ${isOpen ? 'open' : ''}" data-item="${it.id}"><div class="ico">${itemIcon(it)}</div>
    <div><div class="nm" style="color:${rarCol(it)}">${esc(it.name)}</div><div class="sub">${RARITY[it.rar].name} · ${itemLines(it).slice(0, 3).map(esc).join(', ') || '—'}</div></div>
    <div class="tag">${o.price ? '🪙 ' + o.price : o.slotName || (usable ? '' : '🚫')}</div>${more}</div>`;
}
function heroModal(tab) {
  if (tab) heroTab = tab;
  const h = H(), st = calcStats(h);
  let html = `<div class="tabs">${[['stats', 'Stats' + (h.points ? ' ❗' : '')], ['gear', 'Equipped'], ['bag', `Bag (${h.inv.length})`]].map(([k, n]) => `<button class="btn ${heroTab === k ? 'on' : ''}" data-herotab="${k}">${n}</button>`).join('')}</div>`;
  if (heroTab === 'stats') {
    html += `<div class="row between"><b>${CLASSES[h.cls].icon} ${esc(h.name)} — Level ${h.level} ${CLASSES[h.cls].name}</b></div>
      <div class="dim small">XP ${h.xp} / ${xpNeed(h.level)}${h.points ? ` · <b class="goldtxt">${h.points} point${h.points > 1 ? 's' : ''} to spend</b>` : ''}</div>`;
    html += ATTRS.map(a => {
      const bonus = st.a[a.k] - h.attrs[a.k];
      return `<div class="attr"><span>${a.icon}</span><div><b>${a.name}</b><small>${a.desc}</small></div><div class="ctl"><span class="val">${st.a[a.k]}${bonus ? `<i>+${bonus}</i>` : ''}</span>
        ${h.points ? `<button class="btn gold" data-raise="${a.k}">+</button>` : ''}</div></div>`;
    }).join('');
    const F = h.cls === 'fighter';
    html += `<div class="kv"><div><span>Health</span><b>${h.hp}/${st.maxHp}</b></div><div><span>${CLASSES[h.cls].res}</span><b>${h.mp}/${st.maxMp}</b></div>
      <div><span>${F ? 'Attack' : 'Spell power'}</span><b>${Math.round(st.pow)}</b></div><div><span>Armor</span><b>${Math.round(st.def)}</b></div>
      <div><span>Magic resist</span><b>${Math.round(st.res)}</b></div><div><span>Crit chance</span><b>${Math.round(st.crit)}%</b></div>
      <div><span>Dodge</span><b>${Math.round(st.dodge)}%</b></div><div><span>Regen / turn</span><b>${st.regen}</b></div></div>
      <div class="sect">Abilities</div>` +
      ABILITIES.filter(a => a.cls === h.cls).map(a => `<div class="item" style="opacity:${h.level >= a.lvl ? 1 : .45}"><div class="ico">${a.icon}</div><div><div class="nm">${a.name}</div><div class="sub">${a.desc}</div></div><div class="tag">${h.level >= a.lvl ? (a.cost ? a.cost + ' ' + CLASSES[h.cls].res : 'Free') : 'Lv ' + a.lvl}</div></div>`).join('');
  } else if (heroTab === 'gear') {
    html += SLOTS.map(s => {
      const it = h.equip[s.k];
      return it ? itemRow(it, { equipped: true, slotName: s.name }) : `<div class="item" style="opacity:.5"><div class="ico">▫️</div><div><div class="nm">Empty</div><div class="sub">Nothing equipped</div></div><div class="tag">${s.name}</div></div>`;
    }).join('');
  } else {
    html += `<div class="row gap" style="margin-bottom:8px"><button class="btn grow" data-quaff="hp" ${h.potions.hp && mode === 'dungeon' ? '' : 'disabled'}>❤️ Health Potion ×${h.potions.hp}</button><button class="btn grow" data-quaff="mp" ${h.potions.mp && mode === 'dungeon' ? '' : 'disabled'}>${h.cls === 'fighter' ? '⚡' : '🔵'} Tonic ×${h.potions.mp}</button></div>`;
    const inv = h.inv.slice().sort((a, b) => ((b.cls === 'any' || b.cls === h.cls) - (a.cls === 'any' || a.cls === h.cls)) || b.rar - a.rar || b.tier - a.tier);
    html += inv.length ? inv.map(it => itemRow(it)).join('') : '<p class="dim center">Your bag is empty. Slay monsters and open chests to find gear.</p>';
  }
  modal('Hero', html, { onClose: () => { hud(); if (mode === 'town') townScreen(); } });
}
function equip(id) {
  const h = H(), i = h.inv.findIndex(x => x.id === id); if (i < 0) return;
  const it = h.inv[i]; if (it.cls !== 'any' && it.cls !== h.cls) return;
  h.inv.splice(i, 1);
  if (h.equip[it.slot]) h.inv.push(h.equip[it.slot]);
  h.equip[it.slot] = it; sfx('coin'); save(); hud();
}
function quaff(k) {
  const h = H(), st = calcStats(h);
  if (h.potions[k] <= 0 || busy) return;
  if (k === 'hp') { if (h.hp >= st.maxHp) return toast('Already at full health'); h.potions.hp--; h.hp = Math.min(st.maxHp, h.hp + Math.round(st.maxHp * 0.45)); flash('heal'); }
  else { if (h.mp >= st.maxMp) return toast('Already full'); h.potions.mp--; h.mp = Math.min(st.maxMp, h.mp + Math.round(st.maxMp * 0.6)); flash('ward'); }
  sfx('heal'); hud(); save();
}

/* ---------- dungeon: floor handling ---------- */
function enterFloor(n, fromTown) {
  const h = H();
  h.run = h.run || { floors: {} };
  if (fromTown) for (const k in h.run.floors) h.run.floors[k].gone = h.run.floors[k].gone.filter(id => !/^[mf]/.test(id)); // monsters & fountains return
  fl = genFloor(S.seed, n);
  fs = h.run.floors[n] = h.run.floors[n] || { seen: '', gone: [], tr: {} };
  seen = new Uint8Array(fl.W * fl.H);
  for (let i = 0; i < fs.seen.length; i++) seen[i] = +fs.seen[i];
  Object.assign(h.run, { active: true, floor: n, x: fl.sx, y: fl.sy, dir: fl.sdir });
  h.deepest = Math.max(h.deepest, n);
  $('log').innerHTML = '';
  startDungeon();
  log(`Floor ${n} — ${themeFor(n).name}.`, 'info');
  if (S.graves.some(g => g.floor === n)) log('A fallen hero rests somewhere on this floor… 🪦', 'warn');
  toast(`Floor ${n} · ${themeFor(n).name}`);
}
function resumeFloor() {
  const h = H(), n = h.run.floor;
  fl = genFloor(S.seed, n); fs = h.run.floors[n];
  seen = new Uint8Array(fl.W * fl.H);
  for (let i = 0; i < fs.seen.length; i++) seen[i] = +fs.seen[i];
  startDungeon();
}
function startDungeon() {
  const r = H().run;
  show('s-dungeon'); combat = null; busy = false; anim = null;
  $('combat').hidden = true; $('fight').hidden = true; $('explore').hidden = false;
  cam = { x: r.x + 0.5, y: r.y + 0.5, a: r.dir * Math.PI / 2 };
  reveal(); hud(); banner(); save();
}
const solid = (x, y) => x < 0 || y < 0 || x >= fl.W || y >= fl.H || fl.g[y * fl.W + x] === 1;
function liveEnts() {
  const list = fl.ents.filter(e => !fs.gone.includes(e.id));
  S.graves.forEach((g, i) => { if (g.floor === fl.floor) list.push({ id: 'g' + i, type: 'grave', x: g.x, y: g.y, grave: g }); });
  return list;
}
const entAt = (x, y) => liveEnts().filter(e => e.x === x && e.y === y);
function reveal() {
  const r = H().run;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = r.x + dx, y = r.y + dy; if (x >= 0 && y >= 0 && x < fl.W && y < fl.H) seen[y * fl.W + x] = 1; }
  // line of sight along all four corridors
  for (const [dx, dy] of DIRS) {
    let x = r.x, y = r.y;
    for (let i = 0; i < 6; i++) {
      x += dx; y += dy; if (x < 0 || y < 0 || x >= fl.W || y >= fl.H) break;
      seen[y * fl.W + x] = 1; if (solid(x, y)) break;
      if (dx) { seen[(y - 1) * fl.W + x] = 1; seen[(y + 1) * fl.W + x] = 1; } else { seen[y * fl.W + x - 1] = 1; seen[y * fl.W + x + 1] = 1; }
    }
  }
  // spot adjacent traps
  const st = calcStats(H());
  for (const e of liveEnts()) {
    if (e.type !== 'trap' || e.id in fs.tr) continue;
    if (Math.abs(e.x - r.x) + Math.abs(e.y - r.y) === 1) {
      fs.tr[e.id] = Math.random() * 100 < clamp(20 + st.a.wis * 5, 20, 95) ? 1 : 0;
      if (fs.tr[e.id]) { log('You spot a trap nearby! ⚠️', 'warn'); sfx('miss'); }
    }
  }
}
function monsterTpl(e) {
  if (e.type === 'boss') return Object.assign({ key: 'boss' + e.boss, boss: true }, BOSSES[e.boss]);
  return Object.assign({ key: e.mon }, MONSTERS[e.mon]);
}
function sprites() {
  const th = themeFor(fl.floor), out = [];
  for (const e of liveEnts()) {
    if (combat && e === combatEnt) continue;
    if (combat && combatEnt && e.id === combatEnt.id) continue;
    const p = { x: e.x + 0.5, y: e.y + 0.5 };
    switch (e.type) {
      case 'monster': { const t = monsterTpl(e); p.spr = Art.monster(t); p.scale = 0.64; p.bob = true; if (['bat', 'ghost', 'eye', 'imp'].includes(t.art)) p.lift = 0.12; break; }
      case 'boss': p.spr = Art.monster(monsterTpl(e)); p.scale = 0.84; p.bob = true; break;
      case 'chest': p.spr = Art.prop('chest'); p.scale = 0.55; break;
      case 'stairs': p.spr = Art.prop('stairs', th); p.scale = 0.95; break;
      case 'heart': p.spr = Art.prop('heart'); p.scale = 0.8; break;
      case 'fountain': p.spr = Art.prop('fountain'); p.scale = 0.7; break;
      case 'grave': p.spr = Art.prop('grave'); p.scale = 0.7; break;
      case 'trap': if (fs.tr[e.id] !== 1) continue; p.spr = Art.prop('trap'); p.scale = 0.6; break;
    }
    out.push(p);
  }
  return out;
}
function marks() {
  const M = { monster: ['👹', '#e8455a'], boss: ['💀', '#ff8a3c'], chest: ['📦', '#ffcf5a'], stairs: ['🔻', '#5aa9ff'], heart: ['👑', '#ffcf5a'], fountain: ['⛲', '#5ad1ff'], grave: ['🪦', '#9affc8'], trap: ['⚠️', '#ffb347'] };
  return liveEnts().filter(e => e.type !== 'trap' || fs.tr[e.id] === 1).map(e => ({ x: e.x, y: e.y, icon: M[e.type][0], color: M[e.type][1], always: e.type === 'grave' }));
}
function banner() {
  const r = H().run, [dx, dy] = DIRS[r.dir];
  const here = entAt(r.x, r.y), ahead = entAt(r.x + dx, r.y + dy);
  let t = '';
  const foe = ahead.find(e => e.type === 'monster' || e.type === 'boss');
  if (foe) { const m = monsterTpl(foe); t = `${foe.type === 'boss' ? '💀' : '⚔️'} ${m.name} blocks the way`; }
  const s = here.find(e => e.type === 'stairs' || e.type === 'heart');
  const a = $('action');
  if (s && !combat) { a.hidden = false; a.textContent = s.type === 'stairs' ? `Descend to floor ${fl.floor + 1} ▼` : 'Claim the Ember Crown 👑'; }
  else a.hidden = true;
  $('banner').textContent = t;
  $('compass').textContent = 'NESW'[r.dir];
}

/* ---------- movement ---------- */
function move(k) {
  if (mode !== 'dungeon' || combat || anim || busy || !$('modal').hidden) return;
  const r = H().run;
  if (k === 'l' || k === 'r') {
    const d = k === 'l' ? -1 : 1;
    r.dir = (r.dir + d + 4) % 4;
    anim = { fa: cam.a, ta: cam.a + d * Math.PI / 2, fx: cam.x, fy: cam.y, tx: cam.x, ty: cam.y, t0: performance.now(), dur: 170 };
    banner(); return;
  }
  const s = k === 'f' ? 1 : -1, [dx, dy] = DIRS[r.dir];
  const nx = r.x + dx * s, ny = r.y + dy * s;
  if (solid(nx, ny)) { sfx('bump'); return; }
  const foe = entAt(nx, ny).find(e => e.type === 'monster' || e.type === 'boss');
  if (foe) {
    if (k === 'b') { sfx('bump'); return; }
    return startCombat(foe, makeMonster(foe.mon, fl.floor, foe.type === 'boss' ? foe.boss : null));
  }
  r.x = nx; r.y = ny; sfx('step');
  anim = { fa: cam.a, ta: cam.a, fx: cam.x, fy: cam.y, tx: nx + 0.5, ty: ny + 0.5, t0: performance.now(), dur: 190, arrive: true };
}
function arrive() {
  const h = H(), r = h.run, st = calcStats(h);
  r.steps = (r.steps || 0) + 1;
  if (r.steps % 3 === 0 && h.mp < st.maxMp) h.mp++;
  reveal();
  for (const e of entAt(r.x, r.y)) {
    if (e.type === 'chest') openChest(e);
    else if (e.type === 'trap') springTrap(e);
    else if (e.type === 'fountain') { fs.gone.push(e.id); h.hp = st.maxHp; h.mp = st.maxMp; flash('heal'); sfx('heal'); log('You drink from a glowing fountain. Fully restored!', 'good'); }
    else if (e.type === 'grave') claimGrave(e);
    if (!H()) return;
  }
  hud(); banner(); save();
}
function springTrap(e) {
  const h = H(), st = calcStats(h);
  fs.gone.push(e.id);
  if (fs.tr[e.id] === 1) { log('You carefully disarm the trap. (+XP)', 'good'); giveXp(Math.round(4 + fl.floor * 3)); return; }
  if (Math.random() * 100 < Math.min(70, st.a.dex * 3 + st.a.lck * 2)) { log('Spikes burst from the floor — you leap clear!', 'info'); sfx('miss'); return; }
  const d = Math.round(st.maxHp * rnd(0.16, 0.26));
  h.hp = Math.max(0, h.hp - d); shake(); flash('hurt'); sfx('hurt'); float('-' + d, 'hurt', 50, 70);
  log(`A spike trap! You take ${d} damage.`, 'bad');
  if (h.hp <= 0) die('a spike trap');
}
function openChest(e) {
  const h = H(), f = fl.floor;
  if (e.mimic) { log('The chest lurches open — it has TEETH!', 'warn'); return startCombat(e, makeMonster('mimic', f)); }
  fs.gone.push(e.id);
  const st = calcStats(h);
  const gold = Math.round(rnd(14, 30) * (1 + f * 0.6) * (1 + st.a.lck * 0.02));
  const items = [randomItem(f + (Math.random() < 0.25 ? 1 : 0), h.cls, st.a.lck, 0.1)];
  const pots = Math.random() < 0.55 ? (Math.random() < 0.7 ? 'hp' : 'mp') : null;
  reward({ title: 'Treasure chest', icon: '📦', gold, items, pots });
}
function claimGrave(e) {
  const h = H(), g = e.grave;
  S.graves.splice(S.graves.indexOf(g), 1);
  reward({ title: `The grave of ${g.name}`, icon: '🪦', gold: g.gold, items: g.items, note: `You recover everything ${esc(g.name)} carried. Their quest is yours now.` });
}

/* rewards popup (chest, kill, grave). Applies the rewards immediately. */
function giveXp(n) {
  const h = H(); h.xp += n; let ups = 0;
  while (h.xp >= xpNeed(h.level)) { h.xp -= xpNeed(h.level); h.level++; h.points += POINTS_PER_LEVEL; ups++; }
  if (ups) { const st = calcStats(h); h.hp = st.maxHp; h.mp = st.maxMp; }
  return ups;
}
function reward(o) {
  const h = H();
  let html = `<div class="bigico">${o.icon}</div>`;
  if (o.note) html += `<p class="center dim">${o.note}</p>`;
  html += '<div class="loot">';
  if (o.xp) { const before = h.level, ups = giveXp(o.xp); html += `<div>✨ <b>${o.xp}</b> experience</div>`; if (ups) { html += `<div class="goldtxt"><b>⬆️ LEVEL UP! You are now level ${h.level}.</b><br><span class="small">+${ups * POINTS_PER_LEVEL} attribute points · fully healed${newAbilities(before, h.level)}</span></div>`; setTimeout(() => sfx('level'), 300); } }
  if (o.gold) { h.gold += o.gold; html += `<div>🪙 <b>${o.gold}</b> gold</div>`; }
  if (o.pots) { h.potions[o.pots]++; html += `<div>${o.pots === 'hp' ? '❤️ Health Potion' : '🧪 ' + CLASSES[h.cls].res + ' Tonic'}</div>`; }
  html += '</div>';
  for (const it of o.items || []) { h.inv.push(it); openItem = null; html += itemRow(it); }
  html += `<div class="row gap" style="margin-top:12px">${h.points ? '<button class="btn grow" data-herotab="stats">Spend points</button>' : ''}<button class="btn gold grow" id="rw-ok">Continue</button></div>`;
  sfx('coin'); hud(); save();
  modal(o.title, html, { onClose: o.then });
  $('rw-ok').onclick = closeModal;
}
function newAbilities(from, to) {
  const got = ABILITIES.filter(a => a.cls === H().cls && a.lvl > from && a.lvl <= to);
  return got.length ? `<br>New ability: <b>${got.map(a => a.icon + ' ' + a.name).join(', ')}</b>` : '';
}

/* ---------- combat UI ---------- */
const foeURL = {};
function startCombat(ent, m) {
  combat = new Combat(H(), m); combatEnt = ent; busy = false;
  $('combat').hidden = false; $('explore').hidden = true; $('fight').hidden = false; $('action').hidden = true; $('banner').textContent = '';
  const spr = Art.monster(m);
  $('foe').src = foeURL[m.key] || (foeURL[m.key] = spr.img.toDataURL());
  $('foe').className = 'enter'; setTimeout(() => { if ($('foe').className === 'enter') $('foe').className = ''; }, 420);
  $('foe-wrap').classList.toggle('boss', !!m.boss);
  $('foe-name').textContent = (m.boss ? '💀 ' : '') + m.name; $('foe-name').classList.toggle('boss', !!m.boss);
  combat.disp = { e: m.hp };
  log(m.boss ? `${m.name} bars your path!` : `A ${m.name} attacks!`, 'warn');
  sfx(m.boss ? 'die' : 'hurt');
  renderFight();
}
function renderFight() {
  const h = H(), c = combat, m = c.m;
  $('abilities').innerHTML = c.abilities().map(a => `<button class="btn ab ${a.locked ? 'locked' : ''}" data-act="${a.id}" ${a.locked || !a.afford ? 'disabled' : ''}>
    <span class="ico">${a.icon}</span>${a.name}<span class="cost">${a.locked ? 'Lv ' + a.lvl : a.cost ? a.cost + ' ' + CLASSES[h.cls].res : 'free'}</span></button>`).join('');
  $('b-foe').style.transform = `scaleX(${Math.max(0, c.disp.e) / m.maxHp})`; $('t-foe').textContent = `${Math.max(0, c.disp.e)} / ${m.maxHp}`;
  const s = [];
  if (c.e.charged) s.push('⚠️ Charging!'); if (c.e.stun) s.push('💫 Stunned'); if (c.e.burn) s.push('🔥 Burning'); if (c.e.bleed) s.push('🩸 Bleeding'); if (c.e.chill) s.push('❄️ Chilled'); if (c.e.enraged) s.push('😡 Enraged');
  const p = [];
  if (c.p.dot) p.push(c.p.burn ? '🔥' : '☠️'); if (c.p.weak) p.push('⬇️ Weak'); if (c.p.stun) p.push('💫'); if (c.p.ward > 0) p.push('🔰' + c.p.ward);
  $('foe-status').textContent = s.join(' ') + (p.length ? '   You: ' + p.join(' ') : '');
  $('foe').classList.toggle('charge', c.e.charged);
  $('f-hp').disabled = !h.potions.hp; $('f-mp').disabled = !h.potions.mp;
  hud();
}
function foeAnim(cls, ms) { const f = $('foe'); f.className = ''; void f.offsetWidth; f.className = cls; setTimeout(() => { if (f.className === cls) f.className = ''; }, ms); }
function fx(name) { const f = $('fx'); f.className = ''; void f.offsetWidth; f.className = name + ' go'; }
const wait = ms => new Promise(r => setTimeout(r, ms));

async function act(id) {
  if (!combat || busy || combat.over) return;
  const c = combat, h = H();
  const hp0 = h.hp;
  const evs = c.act(id);
  if (!evs.length) return;
  busy = true; $('fight').classList.add('busy');
  // replay events; the hero's shown HP walks from the old value to the real one
  let shownHp = hp0; const realHp = h.hp, realMp = h.mp;
  const setHp = v => { const st = calcStats(h); $('b-hp').style.transform = `scaleX(${v / st.maxHp})`; $('t-hp').textContent = `${v} / ${st.maxHp}`; };
  hud(); setHp(shownHp);
  let result = null;
  for (const e of evs) {
    switch (e.k) {
      case 'log': log(e.t, e.c); break;
      case 'ehit':
        c.disp.e -= e.dmg; if (e.fx) fx(e.fx);
        foeAnim('hit', 330); float((e.crit ? '💥' : '') + e.dmg, e.crit ? 'crit' : 'dmg', 50, e.dot ? 30 : 42);
        sfx(e.crit ? 'crit' : ['fire', 'frost', 'zap', 'bolt', 'drain'].includes(e.fx) ? 'spell' : 'hit');
        $('b-foe').style.transform = `scaleX(${Math.max(0, c.disp.e) / c.m.maxHp})`; $('t-foe').textContent = `${Math.max(0, c.disp.e)} / ${c.m.maxHp}`;
        await wait(e.dot ? 300 : 420); break;
      case 'miss': float(e.who === 'e' ? 'MISS' : 'DODGE', 'info', 50, e.who === 'e' ? 40 : 78); sfx('miss'); await wait(320); break;
      case 'eatk': foeAnim('lunge', 340); await wait(200); break;
      case 'phit': shownHp = Math.max(0, shownHp - e.dmg); setHp(shownHp); if (!e.dot) shake(); flash('hurt'); sfx('hurt'); float('-' + e.dmg, 'hurt', 50, 80); await wait(380); break;
      case 'block': float('ABSORBED', 'info', 50, 78); flash('ward'); await wait(300); break;
      case 'heal':
        if (e.who === 'p') { shownHp += e.amt; setHp(shownHp); flash('heal'); float('+' + e.amt, 'heal', 50, 80); }
        else { c.disp.e += e.amt; float('+' + e.amt, 'heal', 50, 36); $('b-foe').style.transform = `scaleX(${c.disp.e / c.m.maxHp})`; }
        sfx('heal'); await wait(320); break;
      case 'fx':
        if (e.name === 'ward' || e.name === 'defend') flash('ward');
        if (e.name === 'charge' || e.name === 'enrage') { $('foe').classList.add('charge'); sfx('bump'); }
        await wait(260); break;
      case 'end': result = e.result; break;
    }
  }
  void realHp; void realMp;
  c.disp.e = c.m.hp;
  busy = false; $('fight').classList.remove('busy');
  if (!result) { renderFight(); save(); return; }
  if (result === 'win') { foeAnim('die', 900); sfx('win'); await wait(750); victory(); }
  else if (result === 'fled') endCombat();
  else { hud(); await wait(400); die(c.m.name); }
}
function endCombat() {
  combat = null; combatEnt = null;
  $('combat').hidden = true; $('fight').hidden = true; $('explore').hidden = false;
  hud(); banner(); save();
}
function victory() {
  const h = H(), m = combat.m, ent = combatEnt, f = fl.floor, st = calcStats(h);
  fs.gone.push(ent.id); h.kills++;
  const over = h.level - f - 3, xp = m.boss ? m.xp : Math.max(1, Math.round(m.xp * clamp(1 - over * 0.25, 0.1, 1)));   // little to learn from weak foes
  const o = { title: m.boss ? `${m.name} is defeated!` : 'Victory', icon: m.boss ? '🏆' : '⚔️', xp, gold: Math.round(m.gold * (1 + st.a.lck * 0.02)), items: [] };
  if (m.boss) {
    if (!h.bosses.includes(f)) h.bosses.push(f);
    const it = randomItem(f + 1, h.cls, 0, 0, f % 5 === 0 ? 4 : 3);
    it.name = `${BOSSES[ent.boss].short}'s ${BASES[it.base].name}`; it.name = it.name.replace("The Maw's", "Maw's").replace(/^The /, '');
    o.items.push(it); o.pots = 'hp';
    o.note = f >= MAX_FLOOR ? 'The wyrm falls. Its hoard — and the Ember Crown — lie beyond.' : 'The way down is open.';
  } else {
    if (m.key === 'mimic') { o.items.push(randomItem(f + 1, h.cls, st.a.lck, 0.25, 1)); o.gold *= 3; }
    else if (Math.random() < 0.24 + st.a.lck * 0.01) o.items.push(randomItem(f, h.cls, st.a.lck));
    const r = Math.random(); if (r < 0.18) o.pots = 'hp'; else if (r < 0.27) o.pots = 'mp';
  }
  endCombat();
  reward(o);
}
function die(cause) {
  const h = H(), r = h.run;
  sfx('die');
  const items = Object.values(h.equip).filter(Boolean).concat(h.inv);
  S.graves.unshift({ floor: fl.floor, x: r.x, y: r.y, name: h.name, cls: h.cls, level: h.level, items, gold: h.gold });
  const lost = S.graves.splice(3);
  S.hero = null; S.shop = null; combat = null; combatEnt = null; fs = null;
  save();
  modal('You have died', `<div class="bigico">☠️</div>
    <p class="center"><b>${esc(h.name)}</b>, level ${h.level} ${CLASSES[h.cls].name}, was slain by ${esc(cause)} on floor ${fl.floor}.</p>
    <p class="center dim">Everything is lost: ${items.length} items and ${h.gold} gold lie beside the body.</p>
    <p class="center">🪦 A new hero who reaches that very spot on <b>floor ${fl.floor}</b> can reclaim it all.</p>
    ${lost.length ? '<p class="center dim small">An older grave has been swallowed by the dungeon.</p>' : ''}
    <button class="btn gold big" id="die-ok" style="margin-top:10px">Rise again</button>`, { locked: true });
  $('die-ok').onclick = () => { $('modal').hidden = true; createScreen(); };
}
function useStairs() {
  const h = H(), r = h.run, s = entAt(r.x, r.y).find(e => e.type === 'stairs' || e.type === 'heart');
  if (!s || combat) return;
  if (s.type === 'stairs') return enterFloor(fl.floor + 1);
  fs.gone.push(s.id); h.won = true;
  S.hall.push({ name: h.name, cls: h.cls, level: h.level });
  const it = makeItem(pick(basesFor(h.cls)), 11, 4, h.cls); it.name = 'Ember-Crowned ' + BASES[it.base].name;
  sfx('level');
  reward({ title: 'The Ember Crown is yours!', icon: '👑', gold: 1500, items: [it], note: `${esc(h.name)} has conquered all ten floors of Emberdeep. Bards will sing of this. You may keep delving — or begin a new legend.`, then: () => townScreen() });
}

/* ---------- map modal ---------- */
function mapModal() {
  modal(`Floor ${fl.floor} — ${themeFor(fl.floor).name}`, `<canvas id="mapcv"></canvas>
    <div class="legend"><span>🔺 You</span><span>👹 Monster</span><span>💀 Boss</span><span>📦 Chest</span><span>⛲ Fountain</span><span>🔻 Stairs</span><span>⚠️ Trap</span><span>🪦 Grave</span></div>
    <p class="dim small">The boss guards the stairs down. Graves of fallen heroes are always marked.</p>`);
  requestAnimationFrame(() => View.drawMap($('mapcv'), fl, seen, H().run, marks()));
}

/* ---------- main loop ---------- */
let lastDraw = 0;
function frame(t) {
  requestAnimationFrame(frame);
  if (mode !== 'dungeon' || !fl || !H()) return;
  if (anim) {
    const k = Math.min(1, (t - anim.t0) / anim.dur), e = k * (2 - k);
    cam.x = anim.fx + (anim.tx - anim.fx) * e; cam.y = anim.fy + (anim.ty - anim.fy) * e; cam.a = anim.fa + (anim.ta - anim.fa) * e;
    if (k >= 1) { const a = anim; anim = null; const r = H().run; cam.a = r.dir * Math.PI / 2; if (a.arrive) arrive(); }
  } else if (t - lastDraw < 45) return;
  lastDraw = t;
  if (!fs) return;
  View.render(cam, fl, themeFor(fl.floor), sprites(), t);
  View.drawMap($('mini'), fl, seen, H().run, marks(), { cell: 7, follow: true });
}

/* ---------- input wiring ---------- */
function wire() {
  $('btn-continue').onclick = () => { sfx('coin'); const h = H(); if (h.run && h.run.active) resumeFloor(); else townScreen(); };
  $('btn-new').onclick = () => {
    if (H()) confirmBox('Abandon hero?', `<b>${esc(H().name)}</b> will retire forever, taking all gear and gold along. No grave is left behind.`, 'Retire & start anew', () => { S.hero = null; save(); createScreen(); });
    else createScreen();
  };
  $('btn-sound').onclick = () => { S.sound = !S.sound; save(); titleScreen(); sfx('coin'); };
  $('btn-wipe').onclick = () => confirmBox('Erase everything?', 'Deletes your hero, all graves, champions and generates a brand new dungeon.', 'Erase', () => { localStorage.removeItem(SAVE_KEY); load(); titleScreen(); });
  $('c-back').onclick = titleScreen; $('c-go').onclick = finishCreate;
  $('c-classes').onclick = e => { const c = e.target.closest('[data-cls]'); if (c) { draft.cls = c.dataset.cls; draft.add = {}; renderCreate(); } };
  $('c-attrs').onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; draft.add[b.dataset.a] = (draft.add[b.dataset.a] || 0) + (+b.dataset.d); renderCreate(); };
  $('town-floors').onclick = e => { const b = e.target.closest('[data-floor]'); if (b && !b.disabled) { sfx('coin'); enterFloor(+b.dataset.floor, true); } };
  $('t-shop').onclick = () => shopModal(); $('t-hero').onclick = () => heroModal();
  $('t-menu').onclick = () => { save(); titleScreen(); };
  $('m-close').onclick = closeModal;
  $('modal').onclick = e => { if (e.target === $('modal') && !$('m-close').hidden) closeModal(); };
  $('x-map').onclick = mapModal; $('x-hero').onclick = () => heroModal(H().points ? 'stats' : 'gear');
  $('x-hp').onclick = () => quaff('hp'); $('x-mp').onclick = () => quaff('mp');
  $('x-leave').onclick = () => confirmBox('Leave the dungeon?', 'You climb back to Last Hearth with everything you carry. Monsters will return, but slain bosses stay dead and you may re-enter at any floor you have reached.', 'Leave', () => townScreen());
  $('action').onclick = useStairs;
  $('mini').onclick = mapModal;
  document.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => move(b.dataset.mv));
  $('fight').onclick = e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) act(b.dataset.act); };

  // delegated clicks inside the modal (items, tabs, shop)
  $('m-body').addEventListener('click', e => {
    const h = H(); if (!h) return;
    const q = s => e.target.closest(s);
    const inShop = $('m-title').textContent === 'Peddler';
    const redraw = () => inShop ? shopModal(shopTab) : ($('m-title').textContent === 'Hero' ? heroModal() : null);
    let b;
    if ((b = q('[data-herotab]'))) { openItem = null; return heroModal(b.dataset.herotab); }
    if ((b = q('[data-shoptab]'))) { openItem = null; shopTab = b.dataset.shoptab; return shopModal(shopTab); }
    if ((b = q('[data-raise]'))) { if (h.points > 0) { h.points--; h.attrs[b.dataset.raise]++; sfx('coin'); save(); hud(); } return heroModal(); }
    if ((b = q('[data-equip]'))) { equip(b.dataset.equip); openItem = null; toast('Equipped'); return $('m-title').textContent === 'Hero' ? heroModal('gear') : (b.closest('.item').style.opacity = .5, b.remove()); }
    if ((b = q('[data-unequip]'))) { const it = h.equip[b.dataset.unequip]; delete h.equip[b.dataset.unequip]; h.inv.push(it); openItem = null; save(); hud(); return heroModal(); }
    if ((b = q('[data-drop]')) || (b = q('[data-sell]'))) {
      const id = b.dataset.drop || b.dataset.sell, i = h.inv.findIndex(x => x.id === id);
      if (i >= 0) { const it = h.inv.splice(i, 1)[0]; if (mode === 'town') { h.gold += it.value; sfx('coin'); } }
      openItem = null; save(); hud();
      return redraw() || b.closest('.item').remove();
    }
    if ((b = q('[data-buy]'))) { const it = S.shop[+b.dataset.buy], p = it.value * 3; if (h.gold >= p) { h.gold -= p; S.shop.splice(+b.dataset.buy, 1); h.inv.push(it); sfx('coin'); toast('Purchased — find it in your bag'); save(); } openItem = null; return shopModal('buy'); }
    if ((b = q('[data-buypot]'))) { const k = b.dataset.buypot, p = potionPrice(k); if (h.gold >= p) { h.gold -= p; h.potions[k]++; sfx('coin'); save(); } return shopModal('buy'); }
    if ((b = q('[data-quaff]'))) { quaff(b.dataset.quaff); return heroModal(); }
    if (q('#sell-junk')) { for (const it of h.inv.filter(x => x.cls !== 'any' && x.cls !== h.cls)) { h.gold += it.value; h.inv.splice(h.inv.indexOf(it), 1); } sfx('coin'); save(); return shopModal('sell'); }
    if ((b = q('[data-item]'))) {
      openItem = openItem === b.dataset.item ? null : b.dataset.item;
      if (inShop || $('m-title').textContent === 'Hero') return redraw();
      // reward popup: expand in place
      const it = h.inv.find(x => x.id === b.dataset.item); if (it) b.outerHTML = itemRow(it);
    }
  });

  // swipe / tap on the viewport
  let ts = null;
  const vp = $('viewport');
  vp.addEventListener('touchstart', e => { const t = e.touches[0]; ts = { x: t.clientX, y: t.clientY, tm: Date.now() }; }, { passive: true });
  vp.addEventListener('touchend', e => {
    if (!ts || combat) return;
    if (e.target.closest('#mini, #action')) return;
    const t = e.changedTouches[0], dx = t.clientX - ts.x, dy = t.clientY - ts.y; ts = null;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'r' : 'l');
    else if (dy < -30) move('f'); else if (dy > 30) move('b');
    else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      const r = vp.getBoundingClientRect(), fx = (t.clientX - r.left) / r.width;
      move(fx < 0.28 ? 'l' : fx > 0.72 ? 'r' : 'f');
    }
  }, { passive: true });
  window.addEventListener('keydown', e => {
    const k = { ArrowUp: 'f', w: 'f', ArrowDown: 'b', s: 'b', ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r' }[e.key];
    if (k) { e.preventDefault(); move(k); }
    if (e.key === 'm' && mode === 'dungeon' && !combat) mapModal();
    if (e.key === 'Escape' && !$('modal').hidden && !$('m-close').hidden) closeModal();
  });
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('visibilitychange', () => { if (document.hidden && S) save(); });
}
let shopTab = 'buy';

load();
View.init($('view'));
wire();
titleScreen();
requestAnimationFrame(frame);
