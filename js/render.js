'use strict';
/* ===== First-person raycast renderer + map drawing ===== */

const View = (() => {
  const W = 480, H = 360, COL = 2, PLANE = 0.72;
  let cv, g, zbuf = new Float32Array(W / COL);

  function init(canvas) { cv = canvas; cv.width = W; cv.height = H; g = cv.getContext('2d'); g.imageSmoothingEnabled = false; }

  // cam: {x,y (cell-centre coords), a (radians, 0 = north)}; solid(x,y); sprites: [{x,y,spr,scale,lift}]
  function render(cam, fl, th, sprites, t) {
    const tex = Art.wallTex(th);
    const flick = 0.04 * Math.sin(t / 130) + 0.03 * Math.sin(t / 53);
    // ceiling & floor
    let gr = g.createLinearGradient(0, 0, 0, H / 2); gr.addColorStop(0, th.ceil[0]); gr.addColorStop(1, th.ceil[1]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H / 2);
    gr = g.createLinearGradient(0, H / 2, 0, H); gr.addColorStop(0, th.floor[0]); gr.addColorStop(1, th.floor[1]);
    g.fillStyle = gr; g.fillRect(0, H / 2, W, H / 2);

    const dx = Math.sin(cam.a), dy = -Math.cos(cam.a);
    const px = Math.cos(cam.a) * PLANE, py = Math.sin(cam.a) * PLANE;
    const solid = (x, y) => x < 0 || y < 0 || x >= fl.W || y >= fl.H || fl.g[y * fl.W + x] === 1;

    g.fillStyle = th.fog;
    for (let c = 0; c < W / COL; c++) {
      const cx = 2 * (c + 0.5) / (W / COL) - 1;
      const rx = dx + px * cx, ry = dy + py * cx;
      let mx = Math.floor(cam.x), my = Math.floor(cam.y);
      const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry);
      let sx, sy, sdx, sdy, side = 0;
      if (rx < 0) { sx = -1; sdx = (cam.x - mx) * ddx; } else { sx = 1; sdx = (mx + 1 - cam.x) * ddx; }
      if (ry < 0) { sy = -1; sdy = (cam.y - my) * ddy; } else { sy = 1; sdy = (my + 1 - cam.y) * ddy; }
      for (let i = 0; i < 40; i++) {
        if (sdx < sdy) { sdx += ddx; mx += sx; side = 0; } else { sdy += ddy; my += sy; side = 1; }
        if (solid(mx, my)) break;
      }
      const dist = Math.max(0.05, side === 0 ? sdx - ddx : sdy - ddy);
      zbuf[c] = dist;
      const lh = H / dist, y0 = (H - lh) / 2;
      let wx = side === 0 ? cam.y + dist * ry : cam.x + dist * rx; wx -= Math.floor(wx);
      let tx = Math.floor(wx * 64); if ((side === 0 && rx > 0) || (side === 1 && ry < 0)) tx = 63 - tx;
      g.globalAlpha = 1;
      g.drawImage(tex, tx, 0, 1, 64, c * COL, y0, COL, lh);
      const dark = clamp(dist / 9 + (side ? 0.14 : 0) + flick - 0.04, 0, 0.95);
      g.globalAlpha = dark;
      g.fillRect(c * COL, y0 - 1, COL, lh + 2);
    }
    g.globalAlpha = 1;

    // sprites, far to near
    const inv = 1 / (px * dy - dx * py);
    const list = [];
    for (const s of sprites) {
      const rx = s.x - cam.x, ry = s.y - cam.y;
      const tx = inv * (dy * rx - dx * ry), tz = inv * (-py * rx + px * ry);
      if (tz > 0.15) list.push({ s, tx, tz });
    }
    list.sort((a, b) => b.tz - a.tz);
    for (const { s, tx, tz } of list) {
      const size = (H / tz) * s.scale;
      const scx = (W / 2) * (1 + tx / tz);
      const bob = s.bob ? Math.sin(t / 380 + s.x * 3 + s.y) * 0.035 * (H / tz) : 0;
      const bottom = H / 2 + (H / tz) / 2 - (s.lift || 0) * (H / tz) + bob;
      const x0 = scx - size / 2, y0 = bottom - size;
      const iw = s.spr.img.width;
      const c0 = Math.max(0, Math.floor(x0 / COL)), c1 = Math.min(W / COL - 1, Math.ceil((x0 + size) / COL));
      const dark = clamp(tz / 8 - 0.05, 0, 0.92);
      let run = -1;
      const flush = (end) => {
        if (run < 0) return;
        const dxs = Math.max(x0, run * COL), dxe = Math.min(x0 + size, end * COL);
        if (dxe > dxs) {
          const sx0 = (dxs - x0) / size * iw, sw = (dxe - dxs) / size * iw;
          g.globalAlpha = 1; g.drawImage(s.spr.img, sx0, 0, sw, iw, dxs, y0, dxe - dxs, size);
          if (dark > 0.03) { g.globalAlpha = dark; g.drawImage(s.spr.dark, sx0, 0, sw, iw, dxs, y0, dxe - dxs, size); }
        }
        run = -1;
      };
      g.imageSmoothingEnabled = true;
      for (let c = c0; c <= c1; c++) {
        if (zbuf[c] > tz) { if (run < 0) run = c; } else flush(c);
      }
      flush(c1 + 1);
      g.imageSmoothingEnabled = false;
    }
    g.globalAlpha = 1;
    // vignette
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }

  /* Map: draws explored cells. opts: {cell, cx, cy (centre on cell, optional), icons} */
  function drawMap(canvas, fl, seen, hero, marks, opts = {}) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (canvas.width !== cw * dpr) { canvas.width = cw * dpr; canvas.height = ch * dpr; }
    const m = canvas.getContext('2d'); m.setTransform(dpr, 0, 0, dpr, 0, 0);
    m.clearRect(0, 0, cw, ch);
    const cs = opts.cell || Math.floor(Math.min(cw / fl.W, ch / fl.H));
    const ox = opts.follow ? cw / 2 - (hero.x + 0.5) * cs : (cw - fl.W * cs) / 2;
    const oy = opts.follow ? ch / 2 - (hero.y + 0.5) * cs : (ch - fl.H * cs) / 2;
    for (let y = 0; y < fl.H; y++) for (let x = 0; x < fl.W; x++) {
      if (!seen[y * fl.W + x]) continue;
      m.fillStyle = fl.g[y * fl.W + x] ? '#2b2438' : '#8d83a6';
      m.fillRect(ox + x * cs, oy + y * cs, cs + 0.5, cs + 0.5);
    }
    m.textAlign = 'center'; m.textBaseline = 'middle'; m.font = `${Math.max(7, cs * 0.85)}px sans-serif`;
    for (const k of marks) {
      if (!k.always && !seen[k.y * fl.W + k.x]) continue;
      const x = ox + (k.x + 0.5) * cs, y = oy + (k.y + 0.5) * cs;
      if (cs >= 9) m.fillText(k.icon, x, y + 1);
      else { m.fillStyle = k.color; m.beginPath(); m.arc(x, y, cs * 0.36, 0, 7); m.fill(); }
    }
    // hero arrow
    const hx = ox + (hero.x + 0.5) * cs, hy = oy + (hero.y + 0.5) * cs;
    m.save(); m.translate(hx, hy); m.rotate(hero.dir * Math.PI / 2);
    m.fillStyle = '#ffe14d'; m.strokeStyle = '#000'; m.lineWidth = 1;
    const r = Math.max(3.5, cs * 0.48);
    m.beginPath(); m.moveTo(0, -r); m.lineTo(r * 0.8, r * 0.8); m.lineTo(0, r * 0.35); m.lineTo(-r * 0.8, r * 0.8); m.closePath(); m.fill(); m.stroke();
    m.restore();
  }

  return { init, render, drawMap, W, H };
})();
