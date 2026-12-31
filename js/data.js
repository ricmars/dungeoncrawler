'use strict';
/* ===== Static game data + pure rules (no DOM) ===== */

const MAX_FLOOR = 10;

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const ATTRS = [
  { k: 'str', name: 'Strength', icon: '💪', desc: 'Melee damage' },
  { k: 'dex', name: 'Dexterity', icon: '🎯', desc: 'Accuracy, dodge, escaping' },
  { k: 'vit', name: 'Vitality', icon: '❤️', desc: 'Max health, toughness' },
  { k: 'int', name: 'Intellect', icon: '🧠', desc: 'Spell power, max mana' },
  { k: 'wis', name: 'Wisdom', icon: '📖', desc: 'Magic resist, regeneration, spotting traps' },
  { k: 'lck', name: 'Luck', icon: '🍀', desc: 'Critical hits, better loot, more gold' },
];
const CREATE_POINTS = 8;
const POINTS_PER_LEVEL = 2;

const CLASSES = {
  fighter: {
    name: 'Fighter', icon: '⚔️', res: 'Stamina',
    blurb: 'Sword and shield. Tough, hits hard, wears heavy armor.',
    base: { str: 8, dex: 5, vit: 7, int: 2, wis: 3, lck: 3 },
    start: [['sword', 0], ['shield', 0], ['mail', 0]],
  },
  mage: {
    name: 'Mage', icon: '🔮', res: 'Mana',
    blurb: 'Wand and spells. Fragile, but devastating magic.',
    base: { str: 2, dex: 4, vit: 5, int: 9, wis: 6, lck: 3 },
    start: [['wand', 0], ['robe', 0]],
  },
};

const ABILITIES = [
  { id: 'strike', cls: 'fighter', lvl: 1, cost: 0, name: 'Strike', icon: '🗡️', desc: 'A solid blow. Restores a little stamina.' },
  { id: 'power', cls: 'fighter', lvl: 1, cost: 4, name: 'Power Strike', icon: '💥', desc: 'A heavy swing for 180% damage.' },
  { id: 'bash', cls: 'fighter', lvl: 2, cost: 5, name: 'Shield Bash', icon: '🛡️', desc: '90% damage and a good chance to stun.' },
  { id: 'rend', cls: 'fighter', lvl: 4, cost: 6, name: 'Rend', icon: '🩸', desc: 'Wounds the foe so it bleeds for 3 turns.' },
  { id: 'wind', cls: 'fighter', lvl: 6, cost: 8, name: 'Second Wind', icon: '💚', desc: 'Recover 35% of your health.' },
  { id: 'execute', cls: 'fighter', lvl: 8, cost: 10, name: 'Execute', icon: '☠️', desc: '220% damage, 350% against weakened foes.' },
  { id: 'zap', cls: 'mage', lvl: 1, cost: 0, name: 'Wand Zap', icon: '🪄', desc: 'A spark from your wand. Restores a little mana.' },
  { id: 'fire', cls: 'mage', lvl: 1, cost: 5, name: 'Firebolt', icon: '🔥', desc: '160% spell damage and sets the foe ablaze.' },
  { id: 'frost', cls: 'mage', lvl: 2, cost: 6, name: 'Frost Shard', icon: '❄️', desc: '120% damage, chills (weaker attacks), may freeze.' },
  { id: 'ward', cls: 'mage', lvl: 4, cost: 8, name: 'Arcane Ward', icon: '🔰', desc: 'A barrier that absorbs incoming damage.' },
  { id: 'drain', cls: 'mage', lvl: 6, cost: 9, name: 'Drain Life', icon: '🧛', desc: '130% damage, heals you for half of it.' },
  { id: 'bolt', cls: 'mage', lvl: 8, cost: 14, name: 'Chain Lightning', icon: '⚡', desc: 'A devastating 300% damage blast.' },
];

/* ---------- Items ---------- */
const RARITY = [
  { k: 'common', name: 'Common', color: '#c8c8c8', affix: 0, mul: 1 },
  { k: 'magic', name: 'Magic', color: '#5aa9ff', affix: 1, mul: 1.1 },
  { k: 'rare', name: 'Rare', color: '#ffd24a', affix: 2, mul: 1.2 },
  { k: 'epic', name: 'Epic', color: '#c77dff', affix: 3, mul: 1.32 },
  { k: 'legendary', name: 'Legendary', color: '#ff8a3c', affix: 4, mul: 1.5 },
];
const MAT_F = ['Rusty', 'Iron', 'Steel', 'Silvered', 'Mithril', 'Obsidian', 'Runed', 'Dragonbone', 'Celestial', 'Voidforged', 'Mythic', 'Godforged'];
const MAT_M = ['Splintered', 'Oaken', 'Willow', 'Ashen', 'Moonlit', 'Ember', 'Runed', 'Starwoven', 'Celestial', 'Voidtouched', 'Mythic', 'Astral'];
const MAT_J = ['Tarnished', 'Copper', 'Silver', 'Jade', 'Golden', 'Onyx', 'Runed', 'Opal', 'Celestial', 'Void', 'Mythic', 'Astral'];
const BASES = {
  sword: { slot: 'weapon', cls: 'fighter', name: 'Sword', icon: '🗡️', st: t => ({ dmg: 3 + 2.4 * t }) },
  shield: { slot: 'offhand', cls: 'fighter', name: 'Shield', icon: '🛡️', st: t => ({ def: 1.5 + 0.9 * t }) },
  mail: { slot: 'armor', cls: 'fighter', name: 'Mail', icon: '🦺', st: t => ({ def: 2 + 1.5 * t }) },
  helm: { slot: 'head', cls: 'fighter', name: 'Helm', icon: '⛑️', st: t => ({ def: 1 + 0.7 * t }) },
  wand: { slot: 'weapon', cls: 'mage', name: 'Wand', icon: '🪄', st: t => ({ pow: 3 + 2.2 * t }) },
  orb: { slot: 'offhand', cls: 'mage', name: 'Orb', icon: '🔮', st: t => ({ pow: 1 + 0.7 * t, mp: 3 + 2 * t }) },
  robe: { slot: 'armor', cls: 'mage', name: 'Robe', icon: '🥻', st: t => ({ def: 1.5 + 1.0 * t, mp: 2 + 1.5 * t }) },
  hood: { slot: 'head', cls: 'mage', name: 'Hood', icon: '🎩', st: t => ({ def: 0.5 + 0.6 * t, mp: 1 + t }) },
  ring: { slot: 'ring', cls: 'any', name: 'Ring', icon: '💍', st: () => ({}) },
  amulet: { slot: 'neck', cls: 'any', name: 'Amulet', icon: '📿', st: () => ({}) },
};
const SLOTS = [
  { k: 'weapon', name: 'Weapon' }, { k: 'offhand', name: 'Off-hand' }, { k: 'head', name: 'Head' },
  { k: 'armor', name: 'Body' }, { k: 'ring', name: 'Ring' }, { k: 'neck', name: 'Neck' },
];
const AFFIX = {
  str: { name: 'Strength', v: t => 1 + Math.floor(t / 3) + rndi(0, 1) },
  dex: { name: 'Dexterity', v: t => 1 + Math.floor(t / 3) + rndi(0, 1) },
  vit: { name: 'Vitality', v: t => 1 + Math.floor(t / 3) + rndi(0, 1) },
  int: { name: 'Intellect', v: t => 1 + Math.floor(t / 3) + rndi(0, 1) },
  wis: { name: 'Wisdom', v: t => 1 + Math.floor(t / 3) + rndi(0, 1) },
  lck: { name: 'Luck', v: t => 1 + Math.floor(t / 3) + rndi(0, 1) },
  hp: { name: 'Health', v: t => 6 + 3 * t + rndi(0, 4) },
  mp: { name: 'Energy', v: t => 3 + 2 * t + rndi(0, 2) },
  crit: { name: 'Crit %', v: t => 2 + Math.floor(t / 2) + rndi(0, 2) },
  dodge: { name: 'Dodge %', v: t => 2 + Math.floor(t / 3) + rndi(0, 1) },
  def: { name: 'Armor', v: t => 1 + Math.floor(t / 2) },
  regen: { name: 'Regen', v: () => 1 },
};
const STAT_LABEL = { dmg: 'Damage', pow: 'Spell Power', def: 'Armor', mp: 'Energy', hp: 'Health' };

let _iid = 0;
function rollRarity(luck, bonus = 0) {
  const r = Math.random() - luck * 0.004 - bonus;
  if (r < 0.012) return 4;
  if (r < 0.05) return 3;
  if (r < 0.16) return 2;
  if (r < 0.45) return 1;
  return 0;
}
function basesFor(cls) {
  return Object.keys(BASES).filter(b => BASES[b].cls === 'any' || BASES[b].cls === cls);
}
function makeItem(base, tier, rar, owner) {
  tier = clamp(Math.round(tier), 0, 11);
  const B = BASES[base], R = RARITY[rar];
  const it = { id: Date.now().toString(36) + (_iid++).toString(36) + rndi(0, 999), base, tier, rar, slot: B.slot, cls: B.cls, mods: {} };
  const st = B.st(tier);
  for (const k in st) it[k] = Math.max(1, Math.round(st[k] * R.mul));
  let n = R.affix + (B.cls === 'any' ? 1 : 0);
  const cls = B.cls === 'any' ? owner : B.cls;
  const pool = Object.keys(AFFIX).filter(a => !(cls === 'fighter' && a === 'int') && !(cls === 'mage' && a === 'str'));
  while (n-- > 0 && pool.length) {
    const a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    it.mods[a] = AFFIX[a].v(tier);
  }
  const mat = (B.cls === 'fighter' ? MAT_F : B.cls === 'mage' ? MAT_M : MAT_J)[tier];
  it.name = mat + ' ' + B.name;
  if (tier === 0 && base === 'shield') it.name = 'Wooden Shield';
  if (tier === 0 && base === 'mail') it.name = 'Padded Tunic';
  if (tier === 0 && base === 'robe') it.name = 'Tattered Robe';
  it.value = Math.round((8 + tier * 10) * [1, 2, 4, 8, 16][rar]);
  return it;
}
function randomItem(tier, cls, luck = 0, bonus = 0, minRar = 0) {
  const base = pick(basesFor(cls));
  const rar = Math.max(minRar, rollRarity(luck, bonus));
  return makeItem(base, tier, rar, cls);
}
function itemLines(it) {
  const out = [];
  for (const k of ['dmg', 'pow', 'def', 'hp', 'mp']) { const v = (it[k] || 0) + (it.mods[k] || 0); if (v) out.push('+' + v + ' ' + STAT_LABEL[k]); }
  for (const k in it.mods) if (!(k in STAT_LABEL)) out.push('+' + it.mods[k] + ' ' + AFFIX[k].name);
  return out;
}

/* ---------- Hero ---------- */
function xpNeed(level) { return 60 + 80 * level; }

function calcStats(h) {
  const a = Object.assign({}, h.attrs);
  const b = { hp: 0, mp: 0, def: 0, dmg: 0, pow: 0, crit: 0, dodge: 0, regen: 0 };
  for (const s in h.equip) {
    const it = h.equip[s]; if (!it) continue;
    for (const k of ['dmg', 'pow', 'def', 'hp', 'mp']) if (it[k]) b[k] += it[k];
    for (const k in it.mods) { if (k in a) a[k] += it.mods[k]; else b[k] += it.mods[k]; }
  }
  const F = h.cls === 'fighter', L = h.level;
  const st = { a };
  st.maxHp = Math.round(24 + a.vit * 6 + L * (F ? 8 : 5) + b.hp);
  st.maxMp = Math.round(F ? 8 + a.wis + Math.floor(a.vit / 2) + L + b.mp : 8 + a.int * 2 + a.wis + L * 2 + b.mp);
  st.atk = F ? b.dmg + a.str * 1.0 + L : b.pow * 0.8 + a.int * 0.5 + L * 0.5;
  st.pow = F ? st.atk : b.pow + a.int * 1.1 + L;
  st.def = b.def + a.vit * 0.25;
  st.res = a.wis * 0.8 + b.def * 0.3;
  st.crit = Math.min(60, 4 + a.lck + a.dex * 0.3 + b.crit);
  st.dodge = Math.min(40, 2 + a.dex * 0.9 + b.dodge);
  st.hit = 86 + a.dex;
  st.regen = 1 + Math.floor(a.wis / 4) + b.regen;
  return st;
}

function newHero(name, cls, attrs) {
  const h = {
    name, cls, level: 1, xp: 0, points: 0, attrs: Object.assign({}, attrs),
    gold: 30, equip: {}, inv: [], potions: { hp: 2, mp: 1 },
    deepest: 1, kills: 0, run: null, bosses: [], won: false,
  };
  for (const [b, t] of CLASSES[cls].start) { const it = makeItem(b, t, 0, cls); h.equip[it.slot] = it; }
  const st = calcStats(h); h.hp = st.maxHp; h.mp = st.maxMp;
  return h;
}

/* ---------- Monsters ---------- */
// hp/atk/def/xp are multipliers on the floor curve.  eva = dodge %.
const MONSTERS = {
  rat: { name: 'Giant Rat', art: 'rat', pal: ['#8a6f5a', '#4a3a30', '#e7b7a8', '#ff4d4d'], fl: [1, 2], hp: .8, atk: .9, def: .5, xp: .8, eva: 8,
    moves: [{ w: 4, m: 1, txt: 'bites you' }, { w: 1, m: .7, txt: 'gnaws at you with filthy teeth', fx: 'poison', ch: .5 }] },
  slime: { name: 'Green Slime', art: 'slime', pal: ['#58c94a', '#1f6b25', '#c8ffb0', '#102a10'], fl: [1, 3], hp: 1.15, atk: .8, def: .3, xp: .9, eva: 0,
    moves: [{ w: 3, m: 1, txt: 'slams into you' }, { w: 1, m: .8, txt: 'spits acid', mag: true, fx: 'weaken', ch: .4 }] },
  bat: { name: 'Cave Bat', art: 'bat', pal: ['#5b4a6e', '#2a2136', '#b58bd1', '#ffe14d'], fl: [1, 3], hp: .65, atk: 1, def: .4, xp: .9, eva: 20,
    moves: [{ w: 3, m: 1, txt: 'swoops and bites' }, { w: 1, m: .8, txt: 'drinks your blood', fx: 'drain', ch: 1 }] },
  goblin: { name: 'Goblin Cutthroat', art: 'humanoid', pal: ['#6fa84a', '#3c5a2a', '#8a5a2b', '#ffd24a'], opt: { ears: 1, blade: 1 }, fl: [2, 4], hp: .9, atk: 1.15, def: .8, xp: 1, eva: 10,
    moves: [{ w: 3, m: 1, txt: 'slashes you' }, { w: 1, m: 1.5, txt: 'stabs at a weak spot' }] },
  skeleton: { name: 'Skeleton', art: 'skeleton', pal: ['#e8e2cf', '#8f8873', '#3a3a44', '#7df9ff'], fl: [2, 5], hp: 1, atk: 1.1, def: 1.3, xp: 1.05, eva: 4,
    moves: [{ w: 3, m: 1, txt: 'hacks at you' }, { w: 1, m: .9, txt: 'rattles and smashes you', fx: 'stun', ch: .3 }] },
  spider: { name: 'Giant Spider', art: 'spider', pal: ['#3b2f3f', '#191320', '#8f2d56', '#ff3355'], fl: [3, 6], hp: .95, atk: 1.05, def: .8, xp: 1.1, eva: 12,
    moves: [{ w: 2, m: 1, txt: 'lunges with its fangs' }, { w: 2, m: .8, txt: 'injects venom', fx: 'poison', ch: .8 }] },
  ghoul: { name: 'Ghoul', art: 'humanoid', pal: ['#9fb0a3', '#4d5c52', '#5a4a4a', '#c8ff5a'], opt: { claws: 1, hunch: 1 }, fl: [4, 7], hp: 1.2, atk: 1.1, def: .7, xp: 1.15, eva: 5,
    moves: [{ w: 3, m: 1, txt: 'rakes you with claws' }, { w: 1, m: .9, txt: 'bites with paralysing fangs', fx: 'stun', ch: .35 }, { w: 1, m: .9, txt: 'feeds on you', fx: 'drain', ch: 1 }] },
  wraith: { name: 'Wraith', art: 'ghost', pal: ['#7fd6ff', '#1b3a5c', '#d8f6ff', '#ffffff'], fl: [5, 8], hp: .85, atk: 1.2, def: .6, xp: 1.25, eva: 22,
    moves: [{ w: 3, m: 1, txt: 'chills your soul', mag: true }, { w: 1, m: .9, txt: 'drains your life force', mag: true, fx: 'drain', ch: 1 }, { w: 1, m: .6, txt: 'wails a curse', mag: true, fx: 'weaken', ch: .8 }] },
  orc: { name: 'Orc Brute', art: 'humanoid', pal: ['#5d8a55', '#2f4a2c', '#6b6b78', '#ff7733'], opt: { tusks: 1, axe: 1, big: 1 }, fl: [5, 8], hp: 1.35, atk: 1.15, def: 1.1, xp: 1.25, eva: 3,
    moves: [{ w: 3, m: 1, txt: 'cleaves you with its axe' }, { w: 1, charge: true, txt: 'raises its axe high…' }] },
  gazer: { name: 'Gazer', art: 'eye', pal: ['#b0457a', '#5a1c3d', '#ffe9a8', '#35e0a1'], fl: [6, 9], hp: 1, atk: 1.25, def: .8, xp: 1.3, eva: 10,
    moves: [{ w: 3, m: 1, txt: 'blasts you with an eye-ray', mag: true }, { w: 1, m: .7, txt: 'fixes you with a withering stare', mag: true, fx: 'weaken', ch: 1 }, { w: 1, m: .6, txt: 'paralyses you with its gaze', mag: true, fx: 'stun', ch: .5 }] },
  golem: { name: 'Stone Golem', art: 'golem', pal: ['#8d8f98', '#4a4c55', '#ffb347', '#ffd24a'], fl: [7, 10], hp: 1.5, atk: 1.1, def: 1.8, xp: 1.4, eva: 0,
    moves: [{ w: 3, m: 1, txt: 'pounds you with a stone fist' }, { w: 1, charge: true, txt: 'winds up a crushing blow…' }] },
  imp: { name: 'Fire Imp', art: 'imp', pal: ['#e0522d', '#7a1f12', '#ffcf4a', '#fff27a'], fl: [7, 10], hp: .8, atk: 1.3, def: .7, xp: 1.35, eva: 18,
    moves: [{ w: 3, m: 1, txt: 'hurls a fireball', mag: true, fx: 'poison', ch: .4, burn: true }, { w: 1, m: 1.1, txt: 'claws at your face' }] },
  knight: { name: 'Death Knight', art: 'humanoid', pal: ['#3a3d52', '#17182a', '#8a1f2d', '#ff3344'], opt: { helm: 1, blade: 1, big: 1, armor: 1 }, fl: [8, 10], hp: 1.4, atk: 1.25, def: 1.6, xp: 1.5, eva: 6,
    moves: [{ w: 3, m: 1, txt: 'strikes with a black blade' }, { w: 1, m: .9, txt: 'drains you with unholy steel', fx: 'drain', ch: 1 }, { w: 1, charge: true, txt: 'draws back for a killing blow…' }] },
  drake: { name: 'Ember Drake', art: 'dragon', pal: ['#c9632d', '#6a2613', '#ffd27a', '#fff27a'], fl: [9, 10], hp: 1.5, atk: 1.3, def: 1.3, xp: 1.6, eva: 8,
    moves: [{ w: 2, m: 1, txt: 'snaps its jaws' }, { w: 2, m: 1.1, txt: 'breathes fire', mag: true, fx: 'poison', ch: .5, burn: true }] },
  mimic: { name: 'Mimic', art: 'mimic', pal: ['#8a5a2b', '#4a2d12', '#ffd24a', '#ff3355'], fl: [99, 99], hp: 1.4, atk: 1.25, def: 1.2, xp: 2, eva: 0,
    moves: [{ w: 3, m: 1, txt: 'chomps you' }, { w: 1, m: .8, txt: 'lashes you with its tongue', fx: 'stun', ch: .4 }] },
};
const BOSSES = [
  { name: 'Gnawbone the Rat King', short: 'Gnawbone', art: 'rat', pal: ['#6b5a6e', '#2f2533', '#e7b7a8', '#ff2a2a'], opt: { crown: 1 }, eva: 6,
    moves: [{ w: 3, m: 1, txt: 'savages you with yellow fangs' }, { w: 1, m: .8, txt: 'spreads his plague', fx: 'poison', ch: 1 }, { w: 1, charge: true, txt: 'rears up, squealing with rage…' }] },
  { name: 'The Gelatinous Maw', short: 'The Maw', art: 'slime', pal: ['#a24ad6', '#3d1466', '#f0c8ff', '#1a0a2a'], opt: { maw: 1 }, eva: 0,
    moves: [{ w: 3, m: 1, txt: 'engulfs you' }, { w: 2, m: .9, txt: 'sprays corrosive ooze', mag: true, fx: 'weaken', ch: .8 }, { w: 1, heal: .12, txt: 'absorbs the slime around it' }] },
  { name: 'Broodmother Vexa', short: 'Vexa', art: 'spider', pal: ['#2a1f33', '#0e0914', '#c2185b', '#ff2e63'], opt: { crown: 1 }, eva: 10,
    moves: [{ w: 2, m: 1.05, txt: 'impales you on her fangs' }, { w: 2, m: .8, txt: 'pumps you full of venom', fx: 'poison', ch: 1 }, { w: 1, m: .5, txt: 'wraps you in webbing', fx: 'stun', ch: .6 }] },
  { name: 'Warlord Grimjaw', short: 'Grimjaw', art: 'humanoid', pal: ['#7a9a45', '#3b4d22', '#9a9aa8', '#ff5522'], opt: { tusks: 1, axe: 1, big: 1, helm: 1, armor: 1 }, eva: 5,
    moves: [{ w: 3, m: 1, txt: 'hews at you with his war-axe' }, { w: 1, charge: true, txt: 'bellows and heaves his axe overhead…' }, { w: 1, m: .8, txt: 'headbutts you', fx: 'stun', ch: .5 }] },
  { name: 'The Bone Regent', short: 'The Regent', art: 'skeleton', pal: ['#f1ead2', '#9a8f6a', '#3a1f5c', '#c77dff'], opt: { crown: 1, robe: 1 }, eva: 5,
    moves: [{ w: 2, m: 1, txt: 'strikes with a sceptre of bone' }, { w: 2, m: 1.1, txt: 'hurls a bolt of grave-light', mag: true }, { w: 1, heal: .1, txt: 'knits his bones back together' }, { w: 1, m: .6, txt: 'speaks a word of dread', mag: true, fx: 'weaken', ch: 1 }] },
  { name: 'Mournshade', short: 'Mournshade', art: 'ghost', pal: ['#9a7dff', '#22124a', '#e6dcff', '#ffffff'], opt: { crown: 1 }, eva: 20,
    moves: [{ w: 3, m: 1.05, txt: 'passes through you, freezing your blood', mag: true }, { w: 2, m: .9, txt: 'devours your vitality', mag: true, fx: 'drain', ch: 1 }, { w: 1, m: .6, txt: 'shrieks — your limbs lock', mag: true, fx: 'stun', ch: .5 }] },
  { name: 'The All-Seeing', short: 'The All-Seeing', art: 'eye', pal: ['#3f7a8a', '#123540', '#ffe9a8', '#ff3bd4'], opt: { big: 1 }, eva: 8,
    moves: [{ w: 3, m: 1.05, txt: 'sears you with a disintegration ray', mag: true }, { w: 1, m: .7, txt: 'saps your strength with a glare', mag: true, fx: 'weaken', ch: 1 }, { w: 1, m: .6, txt: 'petrifies you with a glance', mag: true, fx: 'stun', ch: .6 }, { w: 1, charge: true, txt: 'opens its central eye wide — light gathers…' }] },
  { name: 'Magmar, Molten Colossus', short: 'Magmar', art: 'golem', pal: ['#4a3530', '#1f1412', '#ff6a1a', '#ffe14d'], opt: { lava: 1 }, eva: 0,
    moves: [{ w: 3, m: 1, txt: 'smashes you with a molten fist' }, { w: 2, m: .9, txt: 'showers you in magma', mag: true, fx: 'poison', ch: .8, burn: true }, { w: 1, charge: true, txt: 'glows white-hot, raising both fists…' }] },
  { name: 'Sir Malrec the Forsworn', short: 'Malrec', art: 'humanoid', pal: ['#2c2f4a', '#0f1022', '#b3122b', '#ff2244'], opt: { helm: 1, blade: 1, big: 1, armor: 1, horns: 1, cape: 1 }, eva: 8,
    moves: [{ w: 3, m: 1.05, txt: 'carves into you with his cursed greatsword' }, { w: 2, m: .9, txt: 'steals your life with dark steel', fx: 'drain', ch: 1 }, { w: 1, charge: true, txt: 'levels his blade at your heart…' }, { w: 1, m: .6, txt: 'curses you', mag: true, fx: 'weaken', ch: 1 }] },
  { name: 'Vharzul the Ember Wyrm', short: 'Vharzul', art: 'dragon', pal: ['#8a1f2d', '#33090f', '#ffb347', '#ffe14d'], opt: { big: 1, crown: 1 }, eva: 6,
    moves: [{ w: 3, m: 1, txt: 'rends you with talons like scythes' }, { w: 2, m: 1.05, txt: 'bathes you in dragonfire', mag: true, fx: 'poison', ch: .8, burn: true }, { w: 1, m: .8, txt: 'batters you with his tail', fx: 'stun', ch: .5 }, { w: 1, charge: true, txt: 'inhales deeply — the air shimmers with heat…' }] },
];

function makeMonster(key, floor, bossIdx) {
  const f = floor;
  const boss = bossIdx != null;
  const d = boss ? BOSSES[bossIdx] : MONSTERS[key];
  const m = {
    key: boss ? 'boss' + bossIdx : key, name: d.name, art: d.art, pal: d.pal, opt: d.opt || {}, boss, moves: d.moves, eva: d.eva || 0,
  };
  const hp = boss ? 4 : d.hp, atk = boss ? 1.4 : d.atk, def = boss ? 1.2 : d.def, xp = boss ? 5 : d.xp;
  m.maxHp = m.hp = Math.round(hp * (16 + 11 * f + 1.6 * f * f));
  m.atk = atk * (6 + 5 * f + 0.25 * f * f);
  m.def = def * (0.5 + 1.0 * f);
  m.xp = Math.round(xp * (10 + 7 * f));
  m.gold = Math.round((boss ? 8 : 1) * rnd(3, 6) * (1 + f * 0.7));
  return m;
}
function monstersForFloor(f) {
  return Object.keys(MONSTERS).filter(k => f >= MONSTERS[k].fl[0] && f <= MONSTERS[k].fl[1]);
}

const THEMES = [
  { name: 'Forgotten Cellars', wall: [112, 100, 92], mortar: [38, 32, 30], floor: ['#15110f', '#4a3f38'], ceil: ['#2c2622', '#0c0a09'], fog: '#050403', accent: '#ffb347', style: 'brick' },
  { name: 'Mossrot Sewers', wall: [78, 104, 82], mortar: [22, 36, 28], floor: ['#0b120d', '#33483a'], ceil: ['#1e2b22', '#070b08'], fog: '#020503', accent: '#7dff8a', style: 'moss' },
  { name: 'Bone Catacombs', wall: [150, 138, 150], mortar: [48, 38, 58], floor: ['#120e16', '#4b4056'], ceil: ['#2a2231', '#0b090e'], fog: '#040306', accent: '#c77dff', style: 'bone' },
  { name: 'Molten Forge', wall: [120, 66, 52], mortar: [255, 110, 30], floor: ['#180805', '#5c2a18'], ceil: ['#33140c', '#0d0503'], fog: '#0a0200', accent: '#ff6a1a', style: 'lava' },
  { name: 'Obsidian Sanctum', wall: [62, 60, 98], mortar: [120, 90, 255], floor: ['#07061a', '#2c2a5a'], ceil: ['#1a1838', '#05040c'], fog: '#020108', accent: '#8a7dff', style: 'rune' },
];
const themeFor = f => THEMES[Math.min(THEMES.length - 1, Math.floor((f - 1) / 2))];

if (typeof module !== 'undefined') module.exports = { MAX_FLOOR, mulberry, rnd, rndi, pick, clamp, ATTRS, CLASSES, ABILITIES, RARITY, BASES, SLOTS, AFFIX, makeItem, randomItem, itemLines, xpNeed, calcStats, newHero, MONSTERS, BOSSES, makeMonster, monstersForFloor, THEMES, themeFor, CREATE_POINTS, POINTS_PER_LEVEL, basesFor };
