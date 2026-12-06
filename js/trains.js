/*
 * Движение составов. По каждой открытой ветке курсируют два поезда в противоположных
 * направлениях. Траектория — замкнутая петля: путь «туда» (смещён вправо от оси),
 * плавный разворот за конечной, путь «обратно» (смещён в другую сторону), разворот.
 * Поэтому встречные составы никогда не проезжают сквозь друг друга.
 */
window.MetroTrains = (function () {
  'use strict';
  const C = window.MetroConfig;
  const N = window.MetroNetwork;
  const G = window.MetroGeometry;
  const Game = window.MetroGame;
  const T = C.BALANCE.trains;

  const lines = {}; // lineId -> { key, path, stops, trains }

  function buildLoop(lineId, builtIds) {
    const line = N.lines[lineId];
    const idx = builtIds.map(id => line.stations.indexOf(id));
    const i0 = Math.min(...idx), i1 = Math.max(...idx);
    const p0 = line.stIdx[i0], p1 = line.stIdx[i1];
    const P = line.path.slice(p0, p1 + 1);
    const stP = line.stIdx.slice(i0, i1 + 1).map(i => i - p0); // индексы станций в P
    const d = T.trackOffset;

    const F = G.offset(P, d);
    const Bk = G.offset(P, -d).reverse();
    const nEnd = G.normalOf(P[P.length - 2], P[P.length - 1]);
    const tEnd = G.unit(P[P.length - 1].x - P[P.length - 2].x, P[P.length - 1].y - P[P.length - 2].y);
    const nStart = G.normalOf(P[0], P[1]);
    const tStart = G.unit(P[0].x - P[1].x, P[0].y - P[1].y);
    const endTurn = G.turnaround(P[P.length - 1], nEnd, tEnd, d, T.turnExtent);
    const startTurn = G.turnaround(P[0], { x: -nStart.x, y: -nStart.y }, tStart, d, T.turnExtent);

    const loopPts = [...F, ...endTurn, ...Bk, ...startTurn, F[0]];
    const path = G.makePath(loopPts);

    const n = stP.length;
    const stops = [];
    for (let k = 1; k < n; k++) stops.push(path.cum[stP[k]]);                    // туда
    const bOff = F.length + endTurn.length;
    for (let k = n - 2; k >= 0; k--) stops.push(path.cum[bOff + (P.length - 1 - stP[k])]); // обратно
    stops.sort((a, b) => a - b);
    const backStart = path.cum[bOff];
    return { path, stops, backStart };
  }

  function nextStop(L, s) {
    for (const x of L.stops) if (x > s + 0.01) return x;
    return L.stops[0] + L.path.length;
  }
  function prevStop(L, s) {
    let best = null;
    for (const x of L.stops) if (x <= s + 0.01) best = x;
    return best === null ? L.stops[L.stops.length - 1] - L.path.length : best;
  }

  function sync() {
    for (const lineId of N.lineOrder) {
      const built = Game.lineBuilt(lineId);
      if (built.length < 2) { delete lines[lineId]; continue; }
      const key = built.join(',');
      const old = lines[lineId];
      if (old && old.key === key) continue;
      const loop = buildLoop(lineId, built);
      const L = { key, path: loop.path, stops: loop.stops, trains: [] };
      if (old) {
        L.trains = old.trains.map(tr => ({ s: (tr.s / old.path.length) * loop.path.length, dwell: 0 }));
      } else {
        L.trains = [{ s: 0, dwell: T.dwell }, { s: loop.backStart, dwell: T.dwell }];
      }
      lines[lineId] = L;
    }
  }

  function moveTrain(L, tr, dt) {
    let guard = 0;
    while (dt > 1e-6 && guard++ < 20) {
      if (tr.dwell > 0) {
        const use = Math.min(tr.dwell, dt);
        tr.dwell -= use; dt -= use;
        continue;
      }
      const next = nextStop(L, tr.s);
      const prev = prevStop(L, tr.s);
      // плавный разгон/торможение у станций
      const near = Math.min(next - tr.s, tr.s - prev);
      const v = T.speed * Math.max(0.3, Math.min(1, near / 28));
      const sub = Math.min(dt, 0.05);
      const step = v * sub;
      if (step >= next - tr.s) {
        dt -= (next - tr.s) / v;
        tr.s = next % L.path.length;
        tr.dwell = T.dwell;
      } else {
        tr.s += step;
        dt -= sub;
        if (tr.s >= L.path.length) tr.s -= L.path.length;
      }
    }
  }

  function update(dt) {
    sync();
    if (dt <= 0) return;
    for (const [lineId, L] of Object.entries(lines)) {
      if (Game.state.broken.trains[lineId]) continue; // ветка стоит
      for (const tr of L.trains) moveTrain(L, tr, dt);
    }
  }

  /** Позиции поездов для отрисовки и хит-теста. */
  function positions() {
    const out = [];
    for (const [lineId, L] of Object.entries(lines)) {
      L.trains.forEach((tr, i) => {
        const p = G.pointAt(L.path, tr.s);
        out.push({ lineId, index: i, x: p.x, y: p.y, angle: p.angle, dwelling: tr.dwell > 0 });
      });
    }
    return out;
  }

  function reset() { for (const k of Object.keys(lines)) delete lines[k]; }

  return { update, positions, reset, sync };
})();
