'use strict';
/* ===== Deterministic floor generation: same seed + floor => same layout ===== */

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N E S W

function genFloor(seed, floor) {
  const R = mulberry((seed ^ (floor * 0x9E3779B1)) >>> 0);
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const S = 13 + 2 * Math.floor((floor + 1) / 2);      // 15 .. 23
  const W = S, H = S;
  const g = new Uint8Array(W * H).fill(1);             // 1 = wall
  const I = (x, y) => y * W + x;
  const open = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1 && g[I(x, y)] === 0;

  // recursive backtracker on odd cells
  const sx = 1 + 2 * ri(0, (W - 3) / 2), sy = 1 + 2 * ri(0, (H - 3) / 2);
  const stack = [[sx, sy]]; g[I(sx, sy)] = 0;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = [];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx * 2, ny = y + dy * 2;
      if (nx > 0 && ny > 0 && nx < W - 1 && ny < H - 1 && g[I(nx, ny)] === 1) opts.push([dx, dy]);
    }
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dy] = opts[Math.floor(R() * opts.length)];
    g[I(x + dx, y + dy)] = 0; g[I(x + dx * 2, y + dy * 2)] = 0;
    stack.push([x + dx * 2, y + dy * 2]);
  }

  const bfs = (fx, fy) => {
    const d = new Int16Array(W * H).fill(-1); d[I(fx, fy)] = 0;
    const q = [[fx, fy]];
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (open(nx, ny) && d[I(nx, ny)] < 0) { d[I(nx, ny)] = d[I(x, y)] + 1; q.push([nx, ny]); }
      }
    }
    return d;
  };
  const nb = (x, y) => DIRS.filter(([dx, dy]) => open(x + dx, y + dy)).map(([dx, dy]) => [x + dx, y + dy]);

  // stairs: farthest dead end; boss stands on its only neighbour
  let dist = bfs(sx, sy), best = -1, ex = sx, ey = sy;
  for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) {
    if (nb(x, y).length === 1 && dist[I(x, y)] > best) { best = dist[I(x, y)]; ex = x; ey = y; }
  }
  const [bx, by] = nb(ex, ey)[0];
  const near = (x, y, tx, ty, r) => Math.abs(x - tx) <= r && Math.abs(y - ty) <= r;

  // loops
  const loops = Math.floor(W * H * 0.035);
  for (let n = 0, tries = 0; n < loops && tries < 2000; tries++) {
    const x = ri(1, W - 2), y = ri(1, H - 2);
    if (g[I(x, y)] !== 1 || near(x, y, ex, ey, 1) || near(x, y, bx, by, 1)) continue;
    const h = open(x - 1, y) && open(x + 1, y) && !open(x, y - 1) && !open(x, y + 1);
    const v = open(x, y - 1) && open(x, y + 1) && !open(x - 1, y) && !open(x + 1, y);
    if (h || v) { g[I(x, y)] = 0; n++; }
  }
  // rooms (3x3 chambers)
  const rooms = 2 + Math.floor(floor / 3);
  for (let n = 0, tries = 0; n < rooms && tries < 200; tries++) {
    const x = 1 + 2 * ri(0, (W - 5) / 2), y = 1 + 2 * ri(0, (H - 5) / 2);
    if (near(ex, ey, x + 1, y + 1, 3) || near(bx, by, x + 1, y + 1, 3)) continue;
    for (let yy = y; yy < y + 3; yy++) for (let xx = x; xx < x + 3; xx++) g[I(xx, yy)] = 0;
    n++;
  }

  dist = bfs(sx, sy);
  // starting facing: toward an open neighbour
  let sdir = 0; for (let d = 0; d < 4; d++) if (open(sx + DIRS[d][0], sy + DIRS[d][1])) { sdir = d; break; }

  const ents = [];
  const used = new Set([I(sx, sy), I(ex, ey), I(bx, by)]);
  const add = (type, x, y, extra) => { used.add(I(x, y)); ents.push(Object.assign({ id: type[0] + ents.length, type, x, y }, extra)); };
  add(floor >= MAX_FLOOR ? 'heart' : 'stairs', ex, ey);
  add('boss', bx, by, { boss: floor - 1 });

  const cells = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (open(x, y) && !used.has(I(x, y)) && dist[I(x, y)] >= 3) cells.push([x, y]);
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  const deadEnds = cells.filter(([x, y]) => nb(x, y).length === 1);
  const take = (list) => { while (list.length) { const c = list.pop(); if (!used.has(I(c[0], c[1]))) return c; } return null; };

  const nChest = 2 + Math.floor(floor / 4) + (R() < 0.5 ? 1 : 0);
  for (let n = 0; n < nChest; n++) { const c = take(deadEnds) || take(cells); if (c) add('chest', c[0], c[1], { mimic: floor >= 3 && R() < 0.12 }); }
  const f = take(cells); if (f) add('fountain', f[0], f[1]);
  const types = monstersForFloor(floor);
  const nMon = 6 + Math.floor(floor * 0.8);
  for (let n = 0; n < nMon; n++) {
    const c = take(cells); if (!c) break;
    add('monster', c[0], c[1], { mon: types[Math.floor(R() * types.length)] });
  }
  const nTrap = 2 + Math.floor(floor / 2);
  for (let n = 0; n < nTrap; n++) { const c = take(cells); if (c && nb(c[0], c[1]).length === 2) add('trap', c[0], c[1]); }

  return { floor, W, H, g, sx, sy, sdir, ents, I };
}

if (typeof module !== 'undefined') module.exports = { genFloor, DIRS };
