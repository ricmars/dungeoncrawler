'use strict';
/* ===== Turn-based combat rules (no DOM). Produces a list of events the UI animates. ===== */

class Combat {
  constructor(hero, mon) {
    this.h = hero; this.m = mon;
    this.p = { stun: 0, dot: 0, dotDmg: 0, burn: false, weak: 0, ward: 0, defend: false };
    this.e = { stun: 0, burn: 0, burnDmg: 0, bleed: 0, bleedDmg: 0, chill: 0, charged: false, enraged: false };
    this.over = null; this.ev = [];
  }
  get st() { return calcStats(this.h); }
  log(t, c) { this.ev.push({ k: 'log', t, c }); }

  abilities() {
    return ABILITIES.filter(a => a.cls === this.h.cls).map(a => Object.assign({ locked: this.h.level < a.lvl, afford: this.h.mp >= a.cost }, a));
  }

  hitMonster(raw, opt = {}) {
    const st = this.st, m = this.m;
    if (!opt.sure && Math.random() * 100 > st.hit - m.eva) { this.ev.push({ k: 'miss', who: 'e' }); this.log('You miss!'); return 0; }
    let d = raw * rnd(0.88, 1.12);
    const crit = Math.random() * 100 < st.crit;
    if (crit) d *= 1.75;
    if (this.p.weak > 0) d *= 0.75;
    d -= opt.mag ? m.def * 0.45 : m.def;
    d = Math.max(1, Math.round(d));
    m.hp = Math.max(0, m.hp - d);
    this.ev.push({ k: 'ehit', dmg: d, crit, fx: opt.fx });
    this.log(`${opt.verb || 'You hit'} ${m.name} for ${d}${crit ? ' — critical!' : ''}`, crit ? 'crit' : 'good');
    return d;
  }
  healHero(n) {
    const st = this.st; n = Math.min(Math.round(n), st.maxHp - this.h.hp);
    this.h.hp += n; if (n > 0) this.ev.push({ k: 'heal', who: 'p', amt: n }); return n;
  }
  hurtHero(raw, mag) {
    const st = this.st;
    let d = raw - (mag ? st.res * 0.5 : st.def * 0.6);
    if (this.p.defend) d *= 0.45;
    d = Math.max(1, Math.round(d));
    if (this.p.ward > 0) {
      const a = Math.min(this.p.ward, d); this.p.ward -= a; d -= a;
      if (a) this.log(`Your ward absorbs ${a}.`, 'info');
      if (d <= 0) { this.ev.push({ k: 'block' }); return 0; }
    }
    this.h.hp = Math.max(0, this.h.hp - d);
    this.ev.push({ k: 'phit', dmg: d, mag });
    return d;
  }

  /* Player acts; returns events */
  act(id) {
    if (this.over) return [];
    this.ev = [];
    const h = this.h, m = this.m, st = this.st, p = this.p, e = this.e;
    p.defend = false;
    let skipEnemy = false;
    if (p.stun > 0) {
      p.stun--; this.log('You are stunned and cannot act!', 'bad');
    } else if (id === 'defend') {
      p.defend = true; h.mp = Math.min(st.maxMp, h.mp + 2 + st.regen);
      this.log('You brace yourself.', 'info'); this.ev.push({ k: 'fx', name: 'defend' });
    } else if (id === 'hp' || id === 'mp') {
      if (h.potions[id] <= 0) return [];
      h.potions[id]--;
      if (id === 'hp') { const n = this.healHero(st.maxHp * 0.45); this.log(`You drink a health potion (+${n}).`, 'good'); p.dot = 0; }
      else { const n = Math.min(Math.round(st.maxMp * 0.6), st.maxMp - h.mp); h.mp += n; this.log(`You drink an energy potion (+${n}).`, 'good'); }
      this.ev.push({ k: 'fx', name: 'potion' });
    } else if (id === 'flee') {
      const ch = clamp((m.boss ? 30 : 55) + st.a.dex * 2 - (m.eva || 0), 15, 95);
      if (Math.random() * 100 < ch) { this.log('You escape!', 'info'); this.over = 'fled'; this.ev.push({ k: 'end', result: 'fled' }); return this.ev; }
      this.log('You fail to get away!', 'bad');
    } else {
      const ab = ABILITIES.find(a => a.id === id);
      if (!ab || ab.cls !== h.cls || h.level < ab.lvl || h.mp < ab.cost) return [];
      h.mp -= ab.cost;
      switch (id) {
        case 'strike': this.hitMonster(st.atk, { fx: 'slash' }); h.mp = Math.min(st.maxMp, h.mp + 2); break;
        case 'power': this.hitMonster(st.atk * 1.8, { fx: 'slash', verb: 'Power Strike hits' }); break;
        case 'bash':
          if (this.hitMonster(st.atk * 0.9, { fx: 'bash', verb: 'Shield Bash hits' }) && Math.random() < (m.boss ? 0.4 : 0.7)) { e.stun = 1; e.charged = false; this.log(`${m.name} is stunned!`, 'info'); }
          break;
        case 'rend':
          if (this.hitMonster(st.atk * 1.0, { fx: 'slash', verb: 'Rend tears' })) { e.bleed = 3; e.bleedDmg = Math.max(2, Math.round(st.atk * 0.45)); this.log(`${m.name} is bleeding.`, 'info'); }
          break;
        case 'wind': { const n = this.healHero(st.maxHp * 0.35); this.log(`You catch your breath (+${n} HP).`, 'good'); this.ev.push({ k: 'fx', name: 'potion' }); break; }
        case 'execute': this.hitMonster(st.atk * (m.hp < m.maxHp * 0.35 ? 3.5 : 2.2), { fx: 'slash', verb: 'Execute cleaves' }); break;
        case 'zap': this.hitMonster(st.atk, { mag: true, fx: 'zap', verb: 'Your wand zaps' }); h.mp = Math.min(st.maxMp, h.mp + 2); break;
        case 'fire':
          if (this.hitMonster(st.pow * 1.6, { mag: true, fx: 'fire', verb: 'Firebolt scorches' })) { e.burn = 3; e.burnDmg = Math.max(2, Math.round(st.pow * 0.3)); }
          break;
        case 'frost':
          if (this.hitMonster(st.pow * 1.2, { mag: true, fx: 'frost', verb: 'Frost Shard pierces' })) {
            e.chill = 3;
            if (Math.random() < (m.boss ? 0.2 : 0.35)) { e.stun = 1; e.charged = false; this.log(`${m.name} is frozen solid!`, 'info'); }
          }
          break;
        case 'ward': p.ward = Math.round(st.pow * 1.6 + 6); this.log(`An arcane ward surrounds you (${p.ward}).`, 'info'); this.ev.push({ k: 'fx', name: 'ward' }); break;
        case 'drain': { const d = this.hitMonster(st.pow * 1.3, { mag: true, fx: 'drain', verb: 'Drain Life saps' }); if (d) { const n = this.healHero(d * 0.5); if (n) this.log(`You absorb ${n} health.`, 'good'); } break; }
        case 'bolt': this.hitMonster(st.pow * 3, { mag: true, fx: 'bolt', verb: 'Chain Lightning blasts' }); break;
      }
    }
    if (m.hp <= 0) return this.win();

    // monster damage-over-time
    if (e.burn > 0) { e.burn--; m.hp = Math.max(0, m.hp - e.burnDmg); this.ev.push({ k: 'ehit', dmg: e.burnDmg, dot: true, fx: 'fire' }); this.log(`${m.name} burns for ${e.burnDmg}.`); }
    if (e.bleed > 0 && m.hp > 0) { e.bleed--; m.hp = Math.max(0, m.hp - e.bleedDmg); this.ev.push({ k: 'ehit', dmg: e.bleedDmg, dot: true }); this.log(`${m.name} bleeds for ${e.bleedDmg}.`); }
    if (m.hp <= 0) return this.win();

    if (!skipEnemy) this.enemyTurn();
    if (h.hp <= 0) return this.lose();

    if (p.dot > 0) {
      p.dot--; h.hp = Math.max(0, h.hp - p.dotDmg);
      this.ev.push({ k: 'phit', dmg: p.dotDmg, dot: true });
      this.log(`${p.burn ? 'Flames sear' : 'Poison burns'} you for ${p.dotDmg}.`, 'bad');
      if (h.hp <= 0) return this.lose();
    }
    if (p.weak > 0) p.weak--;
    if (e.chill > 0) e.chill--;
    h.mp = Math.min(this.st.maxMp, h.mp + this.st.regen);
    return this.ev;
  }

  enemyTurn() {
    const m = this.m, e = this.e, p = this.p, h = this.h, st = this.st;
    if (e.stun > 0) { e.stun--; this.log(`${m.name} cannot move.`, 'info'); return; }
    if (m.boss && !e.enraged && m.hp < m.maxHp * 0.3) { e.enraged = true; this.log(`${m.name} flies into a rage!`, 'bad'); this.ev.push({ k: 'fx', name: 'enrage' }); }
    let atk = m.atk * (e.chill > 0 ? 0.7 : 1) * (e.enraged ? 1.25 : 1);
    let mv;
    if (e.charged) { e.charged = false; mv = { m: 2.3, txt: 'unleashes a devastating blow', big: true }; }
    else {
      let tot = 0; for (const x of m.moves) tot += x.w;
      let r = Math.random() * tot; mv = m.moves[0];
      for (const x of m.moves) { r -= x.w; if (r <= 0) { mv = x; break; } }
      if (mv.heal && m.hp > m.maxHp * 0.75) mv = m.moves[0];
    }
    if (mv.charge) { e.charged = true; this.ev.push({ k: 'fx', name: 'charge' }); this.log(`${m.name} ${mv.txt}  (Defend!)`, 'warn'); return; }
    if (mv.heal) { const n = Math.min(Math.round(m.maxHp * mv.heal), m.maxHp - m.hp); m.hp += n; this.ev.push({ k: 'heal', who: 'e', amt: n }); this.log(`${m.name} ${mv.txt} (+${n}).`, 'warn'); return; }
    this.ev.push({ k: 'eatk', big: mv.big });
    if (!mv.big && Math.random() * 100 < st.dodge) { this.ev.push({ k: 'miss', who: 'p' }); this.log(`${m.name} ${mv.txt} — you dodge!`, 'info'); return; }
    const d = this.hurtHero(atk * mv.m * rnd(0.88, 1.12), mv.mag);
    this.log(`${m.name} ${mv.txt}${d ? ` for ${d}` : ''}.`, 'bad');
    if (d && h.hp > 0 && mv.fx && Math.random() < mv.ch) {
      switch (mv.fx) {
        case 'poison': p.dot = 3; p.burn = !!mv.burn; p.dotDmg = Math.max(1, Math.round(m.atk * 0.22)); this.log(mv.burn ? 'You are on fire!' : 'You are poisoned!', 'bad'); break;
        case 'stun': if (Math.random() * 100 > st.a.wis * 2.5) { p.stun = 1; this.log('You are stunned!', 'bad'); } else this.log('You shake off the daze.', 'info'); break;
        case 'weaken': p.weak = 3; this.log('You feel weakened.', 'bad'); break;
        case 'drain': { const n = Math.min(Math.round(d * 0.6), m.maxHp - m.hp); if (n > 0) { m.hp += n; this.ev.push({ k: 'heal', who: 'e', amt: n }); } break; }
      }
    }
  }
  win() { this.over = 'win'; this.log(`${this.m.name} is slain!`, 'good'); this.ev.push({ k: 'end', result: 'win' }); return this.ev; }
  lose() { this.over = 'lose'; this.ev.push({ k: 'end', result: 'lose' }); return this.ev; }
}

if (typeof module !== 'undefined') module.exports = { Combat };
