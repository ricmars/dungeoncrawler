'use strict';
/* ===== Procedural art: wall textures, monsters and dungeon props, all drawn on canvas ===== */

const Art = (() => {
  const SZ = 128, SCALE = 2;
  const cache = {};
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  /* ---------- helpers ---------- */
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const ch = s => clamp(Math.round(((n >> s) & 255) * f), 0, 255);
    return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
  }
  function grad(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s)); return gr; }
  function rgrad(g, x, y, r, stops) { const gr = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s)); return gr; }
  function body(g, pal, x, y, r) { return rgrad(g, x - r * 0.3, y - r * 0.4, r * 1.5, [shade(pal[0], 1.35), pal[0], pal[1]]); }
  function ell(g, x, y, rx, ry, fill, rot = 0) { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fillStyle = fill; g.fill(); g.stroke(); }
  function poly(g, pts, fill, close = true) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); if (close) g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } g.stroke(); }
  function glowEye(g, x, y, r, col) {
    g.save(); g.shadowColor = col; g.shadowBlur = r * 3;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col; g.fill(); g.fill();
    g.restore();
    g.beginPath(); g.arc(x - r * 0.25, y - r * 0.25, r * 0.4, 0, 7); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill();
  }
  function crown(g, x, y, w) {
    g.save(); g.lineWidth = 1.2; g.strokeStyle = '#5a3c00';
    poly(g, [x - w, y, x - w, y - w * 0.9, x - w * 0.5, y - w * 0.4, x, y - w * 1.1, x + w * 0.5, y - w * 0.4, x + w, y - w * 0.9, x + w, y], grad(g, 0, y - w, 0, y, ['#fff3a0', '#f2b01e']));
    g.fillStyle = '#e8304a'; g.beginPath(); g.arc(x, y - w * 0.35, w * 0.16, 0, 7); g.fill();
    g.restore();
  }
  function shadow(g, x, y, rx) { g.save(); g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(x, y, rx, rx * 0.22, 0, 0, 7); g.fill(); g.restore(); }
  function teeth(g, x0, x1, y, h, n, down = true) {
    g.save(); g.fillStyle = '#fffbe8'; g.lineWidth = 0.8;
    const w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) poly(g, [x0 + i * w, y, x0 + (i + 0.5) * w, y + (down ? h : -h), x0 + (i + 1) * w, y], '#fffbe8');
    g.restore();
  }

  /* ---------- monsters ---------- */
  const draw = {
    slime(g, p, o) {
      shadow(g, 64, 116, 44);
      g.beginPath(); g.moveTo(16, 112);
      g.bezierCurveTo(6, 70, 34, 30, 64, 30); g.bezierCurveTo(96, 30, 122, 70, 112, 112);
      g.bezierCurveTo(100, 120, 28, 120, 16, 112); g.closePath();
      g.fillStyle = rgrad(g, 52, 56, 70, [p[2], p[0], p[1]]); g.fill(); g.stroke();
      g.save(); g.globalAlpha = 0.55; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(44, 52, 9, 14, -0.5, 0, 7); g.fill(); g.restore();
      g.save(); g.globalAlpha = 0.35; g.fillStyle = p[1];
      [[84, 88, 7], [36, 96, 5], [70, 60, 4]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); g.restore();
      if (o.maw) {
        g.fillStyle = p[3]; g.beginPath(); g.ellipse(64, 86, 30, 18, 0, 0, 7); g.fill(); g.stroke();
        teeth(g, 38, 90, 74, 9, 7); teeth(g, 40, 88, 99, 8, 6, false);
        glowEye(g, 44, 56, 6, '#fff27a'); glowEye(g, 84, 56, 6, '#fff27a'); glowEye(g, 64, 46, 4, '#fff27a');
      } else {
        ell(g, 48, 70, 8, 10, '#fff'); ell(g, 80, 70, 8, 10, '#fff');
        g.fillStyle = p[3]; g.beginPath(); g.arc(50, 72, 4, 0, 7); g.arc(82, 72, 4, 0, 7); g.fill();
        g.beginPath(); g.moveTo(52, 92); g.quadraticCurveTo(64, 100, 76, 92); g.stroke();
      }
    },
    rat(g, p, o) {
      shadow(g, 64, 116, 42);
      g.save(); g.lineWidth = 5; g.strokeStyle = p[2]; g.lineCap = 'round';
      g.beginPath(); g.moveTo(96, 100); g.bezierCurveTo(128, 96, 118, 60, 104, 50); g.stroke(); g.restore();
      ell(g, 64, 88, 38, 28, body(g, p, 64, 88, 36));
      ell(g, 36, 44, 13, 15, p[2], -0.3); ell(g, 92, 44, 13, 15, p[2], 0.3);
      g.beginPath(); g.moveTo(34, 52); g.quadraticCurveTo(64, 28, 94, 52); g.quadraticCurveTo(88, 86, 64, 98); g.quadraticCurveTo(40, 86, 34, 52); g.closePath();
      g.fillStyle = body(g, p, 64, 62, 30); g.fill(); g.stroke();
      glowEye(g, 50, 60, 5, p[3]); glowEye(g, 78, 60, 5, p[3]);
      ell(g, 64, 92, 6, 4.5, '#2a1a1a');
      g.save(); g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,255,255,.6)';
      [[-1, -6], [-1, 0], [1, -6], [1, 0]].forEach(([s, dy]) => { g.beginPath(); g.moveTo(64 + s * 8, 90); g.lineTo(64 + s * 30, 88 + dy); g.stroke(); }); g.restore();
      teeth(g, 59, 69, 96, 8, 2);
      ell(g, 34, 112, 10, 5, p[2]); ell(g, 94, 112, 10, 5, p[2]);
      if (o.crown) crown(g, 64, 36, 15);
    },
    bat(g, p) {
      shadow(g, 64, 120, 26);
      const wing = s => {
        g.beginPath(); g.moveTo(64 + s * 10, 60);
        g.quadraticCurveTo(64 + s * 30, 18, 64 + s * 60, 28);
        g.quadraticCurveTo(64 + s * 56, 46, 64 + s * 58, 62);
        g.quadraticCurveTo(64 + s * 48, 56, 64 + s * 42, 72);
        g.quadraticCurveTo(64 + s * 32, 64, 64 + s * 26, 80);
        g.quadraticCurveTo(64 + s * 18, 72, 64 + s * 10, 78); g.closePath();
        g.fillStyle = grad(g, 64, 20, 64 + s * 60, 80, [p[0], p[1]]); g.fill(); g.stroke();
        g.save(); g.lineWidth = 1; g.globalAlpha = 0.5;
        [[58, 62], [42, 72], [26, 80]].forEach(([x, y]) => { g.beginPath(); g.moveTo(64 + s * 22, 36); g.lineTo(64 + s * x, y); g.stroke(); }); g.restore();
      };
      wing(-1); wing(1);
      poly(g, [50, 44, 46, 22, 60, 38], p[0]); poly(g, [78, 44, 82, 22, 68, 38], p[0]);
      ell(g, 64, 64, 17, 24, body(g, p, 64, 60, 22));
      glowEye(g, 57, 54, 4, p[3]); glowEye(g, 71, 54, 4, p[3]);
      g.fillStyle = '#1a0a14'; g.beginPath(); g.ellipse(64, 68, 7, 4, 0, 0, 7); g.fill();
      teeth(g, 58, 70, 66, 7, 2);
    },
    skeleton(g, p, o) {
      shadow(g, 64, 120, 34);
      g.save(); g.lineCap = 'round';
      if (o.robe) {
        poly(g, [34, 62, 94, 62, 106, 120, 22, 120], grad(g, 0, 60, 0, 120, [p[2], shade(p[2], .4)]));
        g.strokeStyle = p[3]; g.lineWidth = 2; g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 120); g.stroke();
      } else {
        g.strokeStyle = '#1c1a16'; g.lineWidth = 8;
        [[54, 96, 50, 120], [74, 96, 78, 120]].forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
        g.strokeStyle = p[0]; g.lineWidth = 5;
        [[54, 96, 50, 120], [74, 96, 78, 120]].forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
      }
      // arms
      const bone = (a, b, c, d, w = 5) => { g.strokeStyle = '#1c1a16'; g.lineWidth = w + 3; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); g.strokeStyle = p[0]; g.lineWidth = w; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
      bone(42, 62, 26, 84); bone(26, 84, 30, 104); bone(86, 62, 104, 80); bone(104, 80, 100, 58);
      // weapon
      g.strokeStyle = '#1c1a16'; g.lineWidth = 6; g.beginPath(); g.moveTo(100, 62); g.lineTo(112, 14); g.stroke();
      g.strokeStyle = o.robe ? p[3] : '#c9d2dc'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(100, 62); g.lineTo(112, 14); g.stroke();
      if (o.robe) glowEye(g, 112, 13, 6, p[3]);
      if (!o.robe) {
        bone(64, 58, 64, 96, 4);
        for (let i = 0; i < 4; i++) { g.strokeStyle = '#1c1a16'; g.lineWidth = 6; g.beginPath(); g.ellipse(64, 66 + i * 8, 18 - i * 2, 4, 0, 0, Math.PI); g.stroke(); g.strokeStyle = p[0]; g.lineWidth = 3.5; g.beginPath(); g.ellipse(64, 66 + i * 8, 18 - i * 2, 4, 0, 0, Math.PI); g.stroke(); }
        ell(g, 64, 98, 13, 5, p[1]);
      }
      g.restore();
      // skull
      g.beginPath(); g.arc(64, 36, 21, Math.PI * 0.9, Math.PI * 2.1); g.lineTo(78, 56); g.lineTo(50, 56); g.closePath();
      g.fillStyle = rgrad(g, 56, 28, 30, ['#fff', p[0], p[1]]); g.fill(); g.stroke();
      g.fillStyle = '#16121c'; g.beginPath(); g.ellipse(55, 36, 6.5, 7.5, 0, 0, 7); g.ellipse(73, 36, 6.5, 7.5, 0, 0, 7); g.fill();
      glowEye(g, 55, 37, 2.8, p[3]); glowEye(g, 73, 37, 2.8, p[3]);
      poly(g, [64, 43, 61, 49, 67, 49], '#16121c');
      g.save(); g.lineWidth = 1; for (let x = 54; x <= 74; x += 4) { g.beginPath(); g.moveTo(x, 51); g.lineTo(x, 57); g.stroke(); } g.restore();
      if (o.crown) crown(g, 64, 19, 15);
    },
    spider(g, p, o) {
      shadow(g, 64, 118, 50);
      g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        const kx = 64 + s * (34 + i * 7), ky = 38 + i * 9, fx = 64 + s * (46 + i * 5), fy = 86 + i * 11;
        g.strokeStyle = '#000'; g.lineWidth = 7; g.beginPath(); g.moveTo(64 + s * 14, 76); g.lineTo(kx, ky); g.lineTo(fx, fy); g.stroke();
        g.strokeStyle = p[0]; g.lineWidth = 4; g.beginPath(); g.moveTo(64 + s * 14, 76); g.lineTo(kx, ky); g.lineTo(fx, fy); g.stroke();
      }
      g.restore();
      ell(g, 64, 54, 26, 28, body(g, p, 64, 50, 28));
      g.save(); g.fillStyle = p[2];
      poly(g, [64, 36, 72, 50, 64, 46, 56, 50], p[2]); poly(g, [64, 52, 70, 64, 64, 72, 58, 64], p[2]); g.restore();
      ell(g, 64, 88, 19, 16, body(g, p, 64, 86, 18));
      [[-9, 82, 4], [9, 82, 4], [-4, 91, 2.6], [4, 91, 2.6], [-14, 90, 2], [14, 90, 2]].forEach(([dx, y, r]) => glowEye(g, 64 + dx, y, r, p[3]));
      poly(g, [56, 99, 54, 112, 61, 102], '#fffbe8'); poly(g, [72, 99, 74, 112, 67, 102], '#fffbe8');
      if (o.crown) crown(g, 64, 28, 12);
    },
    humanoid(g, p, o) {
      const big = o.big ? 1 : 0, sh = 34 + big * 8, hy = o.hunch ? 44 : 36;
      shadow(g, 64, 120, 38);
      if (o.cape) poly(g, [30, 50, 98, 50, 112, 120, 16, 120], grad(g, 0, 50, 0, 120, [p[2], shade(p[2], .35)]));
      // legs
      const cloth = o.armor ? grad(g, 0, 50, 0, 120, [shade(p[0], 1.5), p[0], p[1]]) : grad(g, 0, 50, 0, 120, [p[2], shade(p[2], .5)]);
      poly(g, [46, 92, 62, 92, 60, 120, 42, 120], cloth); poly(g, [66, 92, 82, 92, 86, 120, 68, 120], cloth);
      // torso
      poly(g, [64 - sh, 54, 64 + sh, 54, 64 + sh - 10, 98, 64 - sh + 10, 98], cloth);
      if (o.armor) { g.save(); g.strokeStyle = p[2]; g.lineWidth = 2; g.beginPath(); g.moveTo(64, 56); g.lineTo(64, 96); g.moveTo(48, 70); g.lineTo(80, 70); g.stroke(); g.restore(); }
      else { g.save(); g.fillStyle = '#2a1c10'; g.fillRect(64 - sh + 10, 88, sh * 2 - 20, 5); g.restore(); }
      // arms
      const skin = body(g, p, 64, 50, 40), arm = o.armor ? cloth : skin;
      g.save(); g.lineCap = 'round';
      const limb = (a, b, c, d) => { g.strokeStyle = '#000'; g.lineWidth = 14 + big * 3; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); g.strokeStyle = arm; g.lineWidth = 11 + big * 3; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); };
      limb(64 - sh + 2, 60, 64 - sh - 6, 92); limb(64 + sh - 2, 60, 64 + sh + 8, 82);
      g.restore();
      const hx = 64 + sh + 9;
      if (o.blade) { poly(g, [hx - 3, 80, hx - 5, 22, hx, 12, hx + 5, 22, hx + 3, 80], grad(g, hx - 5, 0, hx + 5, 0, ['#f4f8ff', '#8794a8'])); g.fillStyle = p[2]; g.fillRect(hx - 9, 78, 18, 5); g.strokeRect(hx - 9, 78, 18, 5); }
      if (o.axe) { g.fillStyle = '#5a3a1c'; g.fillRect(hx - 2.5, 16, 5, 84); g.strokeRect(hx - 2.5, 16, 5, 84); g.beginPath(); g.moveTo(hx, 20); g.quadraticCurveTo(hx + 24, 14, hx + 20, 50); g.quadraticCurveTo(hx + 10, 42, hx, 46); g.closePath(); g.fillStyle = grad(g, hx, 0, hx + 22, 0, ['#8794a8', '#f4f8ff']); g.fill(); g.stroke(); }
      if (o.claws) for (const s of [-1, 1]) { const cx = s < 0 ? 64 - sh - 6 : 64 + sh + 8, cy = s < 0 ? 94 : 84; for (let i = -1; i <= 1; i++) poly(g, [cx + i * 4 - 2, cy, cx + i * 6, cy + 13, cx + i * 4 + 2, cy], '#fffbe8'); }
      // head
      if (o.ears) { poly(g, [46, hy, 22, hy - 12, 46, hy + 10], skin); poly(g, [82, hy, 106, hy - 12, 82, hy + 10], skin); }
      if (o.horns) { poly(g, [48, hy - 14, 34, hy - 40, 56, hy - 20], '#d9d2c0'); poly(g, [80, hy - 14, 94, hy - 40, 72, hy - 20], '#d9d2c0'); }
      ell(g, 64, hy, 19 + big * 2, 21, o.helm && o.armor ? cloth : skin);
      if (o.helm) {
        g.beginPath(); g.arc(64, hy - 2, 21 + big * 2, Math.PI, 0); g.lineTo(85 + big * 2, hy + 4); g.lineTo(43 - big * 2, hy + 4); g.closePath();
        g.fillStyle = grad(g, 0, hy - 24, 0, hy + 6, ['#aab3c4', '#4a5060']); if (o.armor) g.fillStyle = cloth; g.fill(); g.stroke();
        if (o.armor) { g.fillStyle = '#05050a'; g.fillRect(47, hy - 2, 34, 9); }
      }
      glowEye(g, 56, hy + 2, 3.4, p[3]); glowEye(g, 72, hy + 2, 3.4, p[3]);
      if (!(o.helm && o.armor)) {
        g.beginPath(); g.moveTo(54, hy + 13); g.quadraticCurveTo(64, hy + 9, 74, hy + 13); g.stroke();
        if (o.tusks) { poly(g, [54, hy + 14, 52, hy + 4, 58, hy + 13], '#fffbe8'); poly(g, [74, hy + 14, 76, hy + 4, 70, hy + 13], '#fffbe8'); }
        else if (o.claws) teeth(g, 56, 72, hy + 12, 4, 4);
      }
    },
    ghost(g, p, o) {
      g.save(); g.globalAlpha = 0.9;
      g.beginPath(); g.moveTo(64, 10);
      g.bezierCurveTo(100, 10, 106, 50, 104, 84);
      g.lineTo(110, 118); g.lineTo(94, 102); g.lineTo(84, 122); g.lineTo(72, 104); g.lineTo(62, 122); g.lineTo(50, 102); g.lineTo(38, 120); g.lineTo(30, 100); g.lineTo(16, 114);
      g.bezierCurveTo(24, 70, 22, 10, 64, 10); g.closePath();
      g.fillStyle = grad(g, 0, 10, 0, 124, [p[2], p[0], p[1], 'rgba(0,0,0,0)']); g.fill(); g.stroke();
      g.restore();
      g.fillStyle = 'rgba(5,5,20,.85)'; g.beginPath(); g.ellipse(64, 46, 22, 26, 0, 0, 7); g.fill();
      glowEye(g, 54, 42, 5, p[3]); glowEye(g, 74, 42, 5, p[3]);
      g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(64, 60, 6, 8, 0, 0, 7); g.fill();
      g.save(); g.lineCap = 'round'; g.lineWidth = 6; g.strokeStyle = p[0];
      g.beginPath(); g.moveTo(26, 66); g.quadraticCurveTo(8, 70, 6, 52); g.moveTo(102, 66); g.quadraticCurveTo(120, 70, 122, 52); g.stroke(); g.restore();
      if (o.crown) crown(g, 64, 16, 14);
    },
    eye(g, p, o) {
      shadow(g, 64, 122, 30);
      g.save(); g.lineCap = 'round';
      [[-40, 20, -52, 6], [-20, 12, -24, -6], [20, 12, 24, -6], [40, 20, 52, 6], [0, 10, 0, -8]].forEach(([dx, dy, ex, ey]) => {
        const x0 = 64 + dx * 0.6, y0 = 44 + dy * 0.5, x1 = 64 + ex, y1 = 22 + ey;
        g.strokeStyle = '#000'; g.lineWidth = 8; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + dx * 0.2, y0 - 14, x1, y1); g.stroke();
        g.strokeStyle = p[0]; g.lineWidth = 5; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + dx * 0.2, y0 - 14, x1, y1); g.stroke();
        ell(g, x1, y1, 6, 6, p[2]); glowEye(g, x1, y1, 2.6, p[3]);
      });
      g.restore();
      ell(g, 64, 72, 42, 40, body(g, p, 64, 68, 42));
      ell(g, 64, 62, 24, 20, rgrad(g, 60, 56, 26, ['#fff', p[2]]));
      g.beginPath(); g.arc(64, 62, 13, 0, 7); g.fillStyle = rgrad(g, 64, 62, 13, [shade(p[3], 1.3), p[3], '#000']); g.fill();
      g.fillStyle = '#000'; g.beginPath(); g.ellipse(64, 62, 3.5, 10, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(57, 55, 3.5, 0, 7); g.fill();
      g.fillStyle = '#1a0510'; g.beginPath(); g.moveTo(36, 90); g.quadraticCurveTo(64, 112, 92, 90); g.quadraticCurveTo(64, 98, 36, 90); g.fill(); g.stroke();
      teeth(g, 42, 86, 92, 7, 7);
    },
    golem(g, p, o) {
      shadow(g, 64, 120, 46);
      const rock = (pts) => { poly(g, pts, grad(g, 0, pts[1] - 10, 0, pts[1] + 50, [shade(p[0], 1.3), p[0], p[1]])); };
      rock([40, 96, 60, 96, 62, 120, 34, 120]); rock([68, 96, 88, 96, 94, 120, 66, 120]);
      rock([10, 48, 30, 44, 34, 84, 24, 104, 6, 98, 4, 70]); rock([118, 48, 98, 44, 94, 84, 104, 104, 122, 98, 124, 70]);
      rock([30, 40, 98, 40, 104, 70, 90, 100, 38, 100, 24, 70]);
      rock([46, 14, 82, 14, 88, 34, 78, 44, 50, 44, 40, 34]);
      g.save(); g.strokeStyle = p[2]; g.lineWidth = o.lava ? 3 : 1.6; g.shadowColor = p[2]; g.shadowBlur = o.lava ? 10 : 5; g.lineJoin = 'round';
      [[40, 52, 52, 62, 46, 76, 58, 90], [88, 50, 78, 64, 86, 80], [60, 44, 66, 56, 62, 66], [14, 60, 22, 74, 16, 90], [112, 62, 106, 78, 112, 92]].forEach(pts => poly(g, pts, null, false));
      g.restore();
      g.fillStyle = '#0a0a0a'; g.fillRect(50, 24, 28, 8);
      glowEye(g, 56, 28, 3.5, p[3]); glowEye(g, 72, 28, 3.5, p[3]);
      if (o.lava) { g.save(); g.shadowColor = p[2]; g.shadowBlur = 14; g.fillStyle = p[2]; g.beginPath(); g.arc(64, 72, 9, 0, 7); g.fill(); g.restore(); glowEye(g, 64, 72, 5, p[3]); }
    },
    imp(g, p) {
      shadow(g, 64, 120, 26);
      for (const s of [-1, 1]) poly(g, [64 + s * 14, 62, 64 + s * 50, 34, 64 + s * 46, 56, 64 + s * 38, 54, 64 + s * 34, 70, 64 + s * 24, 64, 64 + s * 16, 76], grad(g, 64, 30, 64 + s * 50, 70, [p[0], p[1]]));
      g.save(); g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = p[1]; g.beginPath(); g.moveTo(74, 98); g.bezierCurveTo(104, 110, 110, 86, 100, 78); g.stroke(); g.restore();
      poly(g, [100, 78, 94, 70, 106, 70], p[0]);
      ell(g, 64, 84, 19, 22, body(g, p, 64, 80, 22));
      ell(g, 54, 110, 8, 6, p[1]); ell(g, 74, 110, 8, 6, p[1]);
      poly(g, [50, 36, 42, 12, 58, 30], '#2a1010'); poly(g, [78, 36, 86, 12, 70, 30], '#2a1010');
      ell(g, 64, 50, 20, 18, body(g, p, 64, 46, 20));
      glowEye(g, 55, 48, 4.5, p[3]); glowEye(g, 73, 48, 4.5, p[3]);
      g.fillStyle = '#1a0505'; g.beginPath(); g.moveTo(52, 58); g.quadraticCurveTo(64, 70, 76, 58); g.closePath(); g.fill(); teeth(g, 54, 74, 58, 5, 5);
      // flame in hand
      g.save(); g.shadowColor = p[2]; g.shadowBlur = 12;
      g.beginPath(); g.moveTo(30, 96); g.quadraticCurveTo(18, 84, 28, 70); g.quadraticCurveTo(30, 80, 36, 74); g.quadraticCurveTo(44, 88, 36, 96); g.closePath();
      g.fillStyle = grad(g, 0, 70, 0, 96, [p[3], p[2], p[0]]); g.fill(); g.restore();
    },
    dragon(g, p, o) {
      shadow(g, 64, 120, 50);
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(64 + s * 16, 70); g.lineTo(64 + s * 34, 16); g.lineTo(64 + s * 62, 34);
        g.quadraticCurveTo(64 + s * 54, 46, 64 + s * 60, 64); g.quadraticCurveTo(64 + s * 46, 58, 64 + s * 44, 78); g.quadraticCurveTo(64 + s * 32, 70, 64 + s * 22, 86); g.closePath();
        g.fillStyle = grad(g, 64, 20, 64 + s * 60, 80, [shade(p[0], 1.2), p[1]]); g.fill(); g.stroke();
        g.save(); g.globalAlpha = 0.5; g.lineWidth = 1; [[60, 64], [44, 78]].forEach(([x, y]) => { g.beginPath(); g.moveTo(64 + s * 34, 16); g.lineTo(64 + s * x, y); g.stroke(); }); g.restore();
      }
      ell(g, 64, 96, 30, 24, body(g, p, 64, 92, 30));
      g.save(); g.fillStyle = p[2]; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(64, 100, 16, 18, 0, 0, 7); g.fill(); g.restore();
      g.save(); g.lineWidth = 1; g.globalAlpha = 0.5; for (let y = 90; y < 116; y += 6) { g.beginPath(); g.moveTo(52, y); g.lineTo(76, y); g.stroke(); } g.restore();
      for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) poly(g, [64 + s * 28 + i * 5 - 2, 114, 64 + s * 28 + i * 6, 124, 64 + s * 28 + i * 5 + 2, 114], '#fffbe8');
      poly(g, [50, 30, 36, 4, 58, 24], '#e8dcc0'); poly(g, [78, 30, 92, 4, 70, 24], '#e8dcc0');
      g.beginPath(); g.moveTo(42, 38); g.quadraticCurveTo(64, 14, 86, 38); g.lineTo(80, 70); g.quadraticCurveTo(64, 86, 48, 70); g.closePath();
      g.fillStyle = body(g, p, 64, 44, 30); g.fill(); g.stroke();
      g.save(); g.fillStyle = p[3]; g.shadowColor = p[3]; g.shadowBlur = 8;
      poly(g, [46, 44, 58, 48, 50, 52], p[3]); poly(g, [82, 44, 70, 48, 78, 52], p[3]); g.restore();
      g.fillStyle = '#000'; g.fillRect(51.5, 45, 1.6, 6); g.fillRect(75, 45, 1.6, 6);
      g.save(); g.shadowColor = p[2]; g.shadowBlur = 12; g.fillStyle = rgrad(g, 64, 72, 12, [p[3], p[2], '#7a1505']);
      g.beginPath(); g.ellipse(64, 72, 11, 7, 0, 0, 7); g.fill(); g.stroke(); g.restore();
      teeth(g, 54, 74, 66, 5, 5); teeth(g, 55, 73, 78, 4, 4, false);
      g.fillStyle = '#000'; g.beginPath(); g.arc(59, 60, 1.5, 0, 7); g.arc(69, 60, 1.5, 0, 7); g.fill();
      if (o.crown) crown(g, 64, 22, 11);
    },
    mimic(g, p) {
      shadow(g, 64, 118, 44);
      poly(g, [22, 74, 106, 74, 102, 116, 26, 116], grad(g, 0, 74, 0, 116, [p[0], p[1]]));
      g.fillStyle = '#1a0508'; g.fillRect(24, 56, 80, 20); g.strokeRect(24, 56, 80, 20);
      g.save(); g.translate(64, 56); g.rotate(-0.12);
      g.beginPath(); g.moveTo(-44, 0); g.lineTo(-44, -20); g.quadraticCurveTo(0, -46, 44, -20); g.lineTo(44, 0); g.closePath();
      g.fillStyle = grad(g, 0, -40, 0, 0, [shade(p[0], 1.3), p[1]]); g.fill(); g.stroke();
      g.fillStyle = p[2]; g.fillRect(-44, -6, 88, 6); g.strokeRect(-44, -6, 88, 6);
      teeth(g, -40, 40, 0, 12, 8);
      glowEye(g, -16, -20, 6, p[3]); glowEye(g, 16, -20, 6, p[3]);
      g.restore();
      teeth(g, 26, 102, 76, 11, 8, false);
      g.beginPath(); g.moveTo(54, 74); g.bezierCurveTo(50, 96, 70, 100, 66, 122); g.lineTo(82, 118); g.bezierCurveTo(84, 96, 70, 92, 74, 74); g.closePath(); g.fillStyle = '#e8456a'; g.fill(); g.stroke();
      g.fillStyle = p[2]; g.fillRect(22, 92, 84, 5); g.strokeRect(22, 92, 84, 5);
    },
  };

  /* ---------- props ---------- */
  const props = {
    chest(g) {
      shadow(g, 64, 120, 40);
      poly(g, [26, 84, 102, 84, 102, 118, 26, 118], grad(g, 0, 84, 0, 118, ['#a06a30', '#4a2d12']));
      g.beginPath(); g.moveTo(26, 84); g.lineTo(26, 72); g.quadraticCurveTo(64, 48, 102, 72); g.lineTo(102, 84); g.closePath();
      g.fillStyle = grad(g, 0, 56, 0, 84, ['#c98a44', '#6b4018']); g.fill(); g.stroke();
      g.fillStyle = grad(g, 0, 60, 0, 118, ['#ffe680', '#c98a10']);
      [[26, 80, 76, 6], [34, 62, 6, 56], [88, 62, 6, 56]].forEach(r => { g.fillRect(...r); g.strokeRect(...r); });
      g.save(); g.shadowColor = '#ffd24a'; g.shadowBlur = 12; ell(g, 64, 86, 7, 8, '#ffe680'); g.restore();
      g.fillStyle = '#3a2408'; g.fillRect(62.5, 84, 3, 6);
    },
    stairs(g, th) {
      const c = th.accent;
      g.save(); g.shadowColor = c; g.shadowBlur = 18;
      g.beginPath(); g.moveTo(26, 122); g.lineTo(26, 54); g.quadraticCurveTo(64, 6, 102, 54); g.lineTo(102, 122); g.closePath();
      g.fillStyle = '#04030a'; g.fill(); g.restore();
      g.fillStyle = rgrad(g, 64, 100, 60, [c, 'rgba(0,0,0,0)']); g.globalAlpha = 0.45; g.fill(); g.globalAlpha = 1;
      for (let i = 0; i < 5; i++) { const y = 122 - i * 11, w = 36 - i * 5; g.fillStyle = `rgba(255,255,255,${0.26 - i * 0.045})`; g.fillRect(64 - w, y - 9, w * 2, 8); }
      g.lineWidth = 7; g.strokeStyle = '#2a2622'; g.beginPath(); g.moveTo(26, 122); g.lineTo(26, 54); g.quadraticCurveTo(64, 6, 102, 54); g.lineTo(102, 122); g.stroke();
      g.lineWidth = 2; g.strokeStyle = c; g.stroke();
      g.fillStyle = '#fff'; g.font = 'bold 20px serif'; g.textAlign = 'center'; g.globalAlpha = 0.85; g.fillText('▼', 64, 62); g.globalAlpha = 1;
    },
    heart(g) {
      shadow(g, 64, 120, 46);
      g.save(); g.shadowColor = '#ffd24a'; g.shadowBlur = 24;
      g.fillStyle = rgrad(g, 64, 70, 60, ['rgba(255,220,100,.9)', 'rgba(255,170,0,0)']); g.beginPath(); g.arc(64, 70, 60, 0, 7); g.fill(); g.restore();
      g.beginPath(); g.moveTo(14, 120); g.quadraticCurveTo(64, 70, 114, 120); g.closePath(); g.fillStyle = grad(g, 0, 90, 0, 120, ['#ffe680', '#b9770e']); g.fill(); g.stroke();
      for (let i = 0; i < 16; i++) { const x = 24 + (i * 37) % 80, y = 100 + (i * 13) % 18; ell(g, x, y, 5, 2.5, '#fff3a0'); }
      g.save(); g.translate(64, 78); g.scale(2.4, 2.4); crown(g, 0, 0, 12); g.restore();
    },
    trap(g) {
      g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.ellipse(64, 114, 46, 9, 0, 0, 7); g.fill();
      for (let i = 0; i < 7; i++) { const x = 26 + i * 12.5, h = 26 + (i % 2) * 10; poly(g, [x - 5, 116, x, 116 - h, x + 5, 116], grad(g, x - 5, 0, x + 5, 0, ['#f4f8ff', '#69748a'])); }
      g.save(); g.fillStyle = '#b3122b'; g.globalAlpha = 0.8; g.beginPath(); g.arc(51, 96, 2.5, 0, 7); g.arc(76, 100, 2, 0, 7); g.fill(); g.restore();
    },
    fountain(g) {
      shadow(g, 64, 120, 42);
      g.save(); g.shadowColor = '#5ad1ff'; g.shadowBlur = 20;
      g.fillStyle = rgrad(g, 64, 70, 50, ['rgba(120,220,255,.55)', 'rgba(120,220,255,0)']); g.beginPath(); g.arc(64, 70, 50, 0, 7); g.fill(); g.restore();
      poly(g, [54, 92, 74, 92, 80, 120, 48, 120], grad(g, 48, 0, 80, 0, ['#9aa0ac', '#4a4e58']));
      g.beginPath(); g.moveTo(20, 76); g.quadraticCurveTo(64, 112, 108, 76); g.closePath(); g.fillStyle = grad(g, 0, 76, 0, 100, ['#b9bfca', '#565a66']); g.fill(); g.stroke();
      ell(g, 64, 76, 44, 9, rgrad(g, 64, 76, 44, ['#e8fbff', '#3fb8ff', '#1568c9']));
      g.save(); g.strokeStyle = '#c8f4ff'; g.lineWidth = 3; g.lineCap = 'round'; g.shadowColor = '#5ad1ff'; g.shadowBlur = 8;
      for (const s of [-1, 0, 1]) { g.beginPath(); g.moveTo(64, 74); g.quadraticCurveTo(64 + s * 10, 30, 64 + s * 22, 72); g.stroke(); }
      g.restore();
    },
    grave(g) {
      shadow(g, 64, 120, 40);
      g.save(); g.shadowColor = '#9affc8'; g.shadowBlur = 22;
      g.beginPath(); g.moveTo(34, 118); g.lineTo(34, 54); g.quadraticCurveTo(64, 20, 94, 54); g.lineTo(94, 118); g.closePath();
      g.fillStyle = grad(g, 34, 0, 94, 0, ['#aab2ae', '#5c6662']); g.fill(); g.restore(); g.stroke();
      g.fillStyle = '#2a302e'; g.fillRect(60, 46, 8, 40); g.fillRect(48, 58, 32, 8);
      g.fillStyle = '#3d5a3a'; g.beginPath(); g.ellipse(64, 118, 44, 7, 0, 0, 7); g.fill(); g.stroke();
      g.save(); g.globalAlpha = 0.8; g.fillStyle = '#9affc8'; [[30, 40, 2.5], [100, 60, 2], [84, 22, 2], [44, 20, 1.6]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); g.restore();
    },
  };

  function make(fn, aura) {
    const c = mk(SZ * SCALE, SZ * SCALE), g = c.getContext('2d');
    g.scale(SCALE, SCALE); g.lineWidth = 2; g.strokeStyle = '#0c0a10'; g.lineJoin = 'round';
    if (aura) { g.fillStyle = rgrad(g, 64, 66, 64, [aura, 'rgba(0,0,0,0)']); g.globalAlpha = 0.45; g.fillRect(0, 0, 128, 128); g.globalAlpha = 1; }
    fn(g);
    // dark silhouette used for distance fog
    const d = mk(c.width, c.height), dg = d.getContext('2d');
    dg.drawImage(c, 0, 0); dg.globalCompositeOperation = 'source-in'; dg.fillStyle = '#000'; dg.fillRect(0, 0, d.width, d.height);
    return { img: c, dark: d };
  }
  function monster(m) {
    const key = 'm:' + m.key;
    return cache[key] || (cache[key] = make(g => draw[m.art](g, m.pal, m.opt || {}), m.boss ? m.pal[2] : null));
  }
  function prop(name, th) {
    const key = 'p:' + name + (name === 'stairs' ? th.name : '');
    return cache[key] || (cache[key] = make(g => props[name](g, th)));
  }

  /* ---------- wall textures ---------- */
  function wallTex(th) {
    const key = 't:' + th.name; if (cache[key]) return cache[key];
    const T = 64, c = mk(T, T), g = c.getContext('2d'), R = mulberry(th.name.length * 7919);
    const col = (b, f) => `rgb(${b.map(v => clamp(Math.round(v * f), 0, 255)).join(',')})`;
    g.fillStyle = col(th.mortar, 1); g.fillRect(0, 0, T, T);
    const rows = 4, bh = T / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? 16 : 0;
      for (let x = -16; x < T; x += 32) {
        const f = 0.8 + R() * 0.4, bx = x + off + 1, by = r * bh + 1, bw = 30, h = bh - 2;
        const gr = g.createLinearGradient(0, by, 0, by + h); gr.addColorStop(0, col(th.wall, f * 1.15)); gr.addColorStop(1, col(th.wall, f * 0.8));
        g.fillStyle = gr; g.fillRect(bx, by, bw, h);
        g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(bx, by, bw, 1);
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(bx, by + h - 1, bw, 1);
      }
    }
    for (let i = 0; i < 500; i++) { g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.06)'; g.fillRect(R() * T, R() * T, 1, 1); }
    if (th.style === 'moss') for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${40 + R() * 40},${130 + R() * 60},60,${0.25 + R() * 0.3})`; const x = R() * T, y = R() * T; g.beginPath(); g.ellipse(x, y, 2 + R() * 5, 1 + R() * 3, 0, 0, 7); g.fill(); }
    if (th.style === 'bone') for (let i = 0; i < 3; i++) { const x = 10 + i * 22, y = 8 + ((i * 37) % 3) * 16; g.fillStyle = '#e8e2cf'; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.fillRect(x - 3, y + 2, 6, 4); g.fillStyle = '#1a1420'; g.fillRect(x - 3, y - 1, 2, 2); g.fillRect(x + 1, y - 1, 2, 2); }
    if (th.style === 'rune') { g.strokeStyle = 'rgba(160,140,255,.8)'; g.lineWidth = 1; g.shadowColor = '#8a7dff'; g.shadowBlur = 4; for (let i = 0; i < 3; i++) { const x = 8 + i * 22, y = 22 + (i % 2) * 16; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y + 8); g.lineTo(x - 3, y + 6); g.lineTo(x + 5, y - 1); g.stroke(); } g.shadowBlur = 0; }
    if (th.style === 'brick') { g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(40, 2); g.lineTo(44, 12); g.lineTo(41, 20); g.lineTo(46, 30); g.stroke(); }
    return (cache[key] = c);
  }

  return { monster, prop, wallTex, mk };
})();
