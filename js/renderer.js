/* Отрисовка карты на Canvas + камера (зум/панорама) + хит-тест. */
window.MetroRenderer = (function () {
  'use strict';
  const C = window.MetroConfig;
  const N = window.MetroNetwork;
  const G = window.MetroGeometry;
  const Game = window.MetroGame;
  const MAP = () => N.layout.map;

  let canvas, ctx, dpr = 1, cw = 0, ch = 0;
  const cam = { s: 1, tx: 0, ty: 0, fit: 1 };
  let labelBoxes = [];   // {id, x, y, w, h, ox, oy, angle} в координатах карты
  let pillBoxes = [];
  let onLayoutChange = null;

  const FONT = '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif';
  const fmt = v => Math.round(v).toLocaleString('ru-RU');

  function init(c, layoutCb) {
    canvas = c;
    ctx = canvas.getContext('2d');
    onLayoutChange = layoutCb;
    resize();
  }

  /** Подгоняет канвас под контейнер и выбирает раскладку, дающую самый крупный масштаб. */
  function resize() {
    // запоминаем центр вида, чтобы не сбрасывать зум при мелких изменениях размера
    const prev = cw > 1 && fitted ? { c: toMap(cw / 2, ch / 2), rel: cam.s / cam.fit } : null;
    dpr = window.devicePixelRatio || 1;
    const r = canvas.getBoundingClientRect();
    cw = Math.max(1, r.width); ch = Math.max(1, r.height);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    const fitOf = m => Math.min(cw / m.width, ch / m.height);
    const want = fitOf(C.LAYOUTS.landscape.map) > fitOf(C.LAYOUTS.portrait.map) ? 'landscape' : 'portrait';
    let layoutChanged = false;
    if (want !== N.layoutName) {
      N.applyLayout(want);
      layoutChanged = true;
      if (onLayoutChange) onLayoutChange(want);
    }
    fit();
    if (prev && !layoutChanged && prev.rel > 1.01) {
      cam.s = cam.fit * prev.rel;
      cam.tx = cw / 2 - prev.c.x * cam.s;
      cam.ty = ch / 2 - prev.c.y * cam.s;
    }
  }

  let fitted = false;
  let touchK = 1;   // увеличенные зоны нажатия для пальца
  function setTouch(on) { touchK = on ? 1.8 : 1; }

  function fit() {
    fitted = true;
    const pad = 12;
    const m = MAP();
    cam.fit = Math.min((cw - pad * 2) / m.width, (ch - pad * 2) / m.height);
    cam.s = cam.fit;
    cam.tx = (cw - m.width * cam.s) / 2;
    cam.ty = (ch - m.height * cam.s) / 2;
  }

  const toMap = (sx, sy) => ({ x: (sx - cam.tx) / cam.s, y: (sy - cam.ty) / cam.s });

  function zoomAt(sx, sy, factor) {
    const before = toMap(sx, sy);
    cam.s = Math.max(cam.fit * 0.8, Math.min(Math.max(cam.fit * 8, 4), cam.s * factor));
    cam.tx = sx - before.x * cam.s;
    cam.ty = sy - before.y * cam.s;
  }
  function pan(dx, dy) { cam.tx += dx; cam.ty += dy; }

  /* ───────────── Фон ───────────── */
  function drawBackground() {
    // Фон сплошной — весь канвас уже залит C.BACKGROUND; здесь только оформление схемы
    const L = N.layout;
    ctx.fillStyle = '#ffffff';
    ctx.font = '42px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Схема омского метрополитена', L.title.x, L.title.y);
    drawLogo(L.logo.x, L.logo.y);
    for (const ic of L.icons) drawIcon(ic);
  }

  function drawLogo(x, y) {
    ctx.save();
    ctx.strokeStyle = '#e8242a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(x, y + 8, 72, Math.PI * 0.98, Math.PI * 2.02);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y + 8, 72, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
    ctx.fillStyle = '#e8242a';
    ctx.font = 'bold 118px "Arial Black", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('M', x, y + 42);
    ctx.font = 'bold 19px ' + FONT;
    ctx.fillText('ОМСК', x - 76, y + 46);
    ctx.fillText('МЕТРО', x + 82, y + 46);
    ctx.restore();
  }

  function drawIcon(ic) {
    ctx.save();
    ctx.translate(ic.x, ic.y);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    if (ic.type === 'plane') {
      ctx.font = '40px "Apple Symbols", "Segoe UI Symbol", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.rotate(-Math.PI / 2);
      ctx.fillText('\u2708\uFE0E', 0, 0);
    } else if (ic.type === 'anchor') {
      ctx.font = '24px "Apple Symbols", "Segoe UI Symbol", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('\u2693\uFE0E', 0, 0);
    } else if (ic.type === 'train') {
      roundRect(-11, -14, 22, 24, 6); ctx.fill();
      ctx.fillStyle = '#1b5296';
      roundRect(-7, -10, 14, 8, 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-5, 4, 2, 0, 7); ctx.arc(5, 4, 2, 0, 7); ctx.fill();
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-7, 12); ctx.lineTo(-12, 18); ctx.moveTo(7, 12); ctx.lineTo(12, 18); ctx.stroke();
    } else if (ic.type === 'bus') {
      roundRect(-22, -8, 44, 15, 5); ctx.fill();
      ctx.fillStyle = '#1b5296';
      for (let i = 0; i < 4; i++) ctx.fillRect(-18 + i * 9, -5, 7, 5);
    }
    ctx.restore();
  }

  /* ───────────── Линии ───────────── */
  function strokePts(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }

  function drawSegments(t, inc, hover) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // план строительства
    for (const lineId of N.lineOrder) {
      const line = N.lines[lineId];
      for (const seg of N.lineSegments[lineId]) {
        if (Game.segmentBuilt(seg)) continue;
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = line.color;
        ctx.lineWidth = 7;
        ctx.setLineDash([9, 9]);
        strokePts(seg.points);
        ctx.restore();
      }
    }
    // построенные перегоны
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    for (const lineId of N.lineOrder) {
      const line = N.lines[lineId];
      const stopped = inc.lines[lineId].stopped;
      for (const seg of N.lineSegments[lineId]) {
        if (!Game.segmentBuilt(seg)) continue;
        const broken = !!Game.state.broken.segments[seg.id];
        const hovered = hover && ((hover.kind === 'segment' && hover.id === seg.id) ||
          (hover.kind === 'train' && hover.lineId === lineId));
        ctx.save();
        if (broken) {
          ctx.strokeStyle = `rgba(255,40,40,${0.35 + 0.5 * pulse})`;
          ctx.lineWidth = 22;
          strokePts(seg.points);
        }
        if (hovered) {
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 19;
          strokePts(seg.points);
        }
        ctx.globalAlpha = stopped ? 0.45 : 1;
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 14;
        strokePts(seg.points);
        ctx.strokeStyle = line.color;
        ctx.lineWidth = 12;
        strokePts(seg.points);
        // два пути: центральный разделитель
        if (line.stripe) {
          ctx.strokeStyle = line.stripe;
          ctx.lineWidth = 3.2;
        } else {
          ctx.strokeStyle = 'rgba(0,0,0,0.3)';
          ctx.lineWidth = 1.2;
        }
        strokePts(seg.points);
        if (stopped) {
          ctx.globalAlpha = 0.5 + 0.4 * pulse;
          ctx.strokeStyle = '#ff3b3b';
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 8]);
          ctx.lineDashOffset = -t * 20;
          strokePts(seg.points);
        }
        ctx.restore();
      }
    }
  }

  /* ───────────── Станции ───────────── */
  function drawStations(t, avail, hover) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    for (const s of Object.values(N.stations)) {
      const built = Game.isBuilt(s.id);
      const offer = avail[s.id];
      const broken = !!Game.state.broken.stations[s.id];
      const color = N.lines[s.primary].color;
      const hovered = hover && hover.kind === 'station' && hover.id === s.id;
      ctx.save();
      if (built) {
        if (hovered) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; circle(s.x, s.y, 15); ctx.fill(); }
        if (s.interchange) {
          ctx.fillStyle = '#ffffff';
          circle(s.x, s.y, 10.5); ctx.fill();
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = color;
          ctx.stroke();
        } else {
          ctx.fillStyle = color;
          circle(s.x, s.y, 9); ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = 'rgba(0,0,0,0.25)';
          ctx.stroke();
        }
      } else if (offer) {
        const r = 11 + pulse * 3;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        circle(s.x, s.y, r); ctx.fill();
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = hovered ? '#ffffff' : 'rgba(255,255,255,0.85)';
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = color;
        circle(s.x, s.y, 6.5); ctx.fill();
      } else {
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 2;
        ctx.strokeStyle = color;
        ctx.fillStyle = C.BACKGROUND;
        circle(s.x, s.y, 7); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
      if (broken) {
        ctx.save();
        ctx.strokeStyle = `rgba(255,45,45,${0.5 + 0.5 * pulse})`;
        ctx.lineWidth = 3.5;
        circle(s.x, s.y, 14 + pulse * 3); ctx.stroke();
        ctx.restore();
        const bdx = N.layoutName === 'landscape' ? (s.lbl.align === 'right' ? 14 : -14) : 13;
        drawBadge(s.x + bdx, s.y - 14, t);
      }
    }
  }

  const DIAG = 40 * Math.PI / 180;

  function drawLabels(avail) {
    labelBoxes = [];
    ctx.save();
    ctx.font = 'bold 15px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 3;
    for (const s of Object.values(N.stations)) {
      const built = Game.isBuilt(s.id);
      const lbl = s.lbl;
      const lines = s.labelLines;
      ctx.globalAlpha = built ? 1 : (avail[s.id] ? 0.9 : 0.62);
      ctx.fillStyle = N.lines[s.primary].labelColor;

      if (lbl.diag) {
        // наклонная подпись (горизонтальная раскладка)
        const up = lbl.diag === 'up';
        const ox = s.x + 7, oy = s.y + (up ? -13 : 13);
        const angle = up ? -DIAG : DIAG;
        const w = ctx.measureText(lines[0]).width;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(angle);
        ctx.textAlign = 'left';
        ctx.fillText(lines[0], 0, 0);
        ctx.restore();
        labelBoxes.push({ id: s.id, ox, oy, angle, x: -2, y: -10, w: w + 4, h: 20 });
        continue;
      }

      const lh = 26;
      const x = s.x + lbl.dx;
      const y0 = s.y + lbl.dy - (lines.length - 1) * lh / 2;
      ctx.textAlign = lbl.align;
      let w = 0;
      lines.forEach((ln, i) => {
        ctx.fillText(ln, x, y0 + i * lh);
        w = Math.max(w, ctx.measureText(ln).width);
      });
      const bx = lbl.align === 'center' ? x - w / 2 : (lbl.align === 'right' ? x - w : x);
      labelBoxes.push({ id: s.id, ox: 0, oy: 0, angle: 0, x: bx - 2, y: y0 - 10, w: w + 4, h: (lines.length - 1) * lh + 20 });
    }
    ctx.restore();
  }

  function inLabelBox(p, b) {
    const dx = p.x - b.ox, dy = p.y - b.oy;
    const c = Math.cos(-b.angle), sn = Math.sin(-b.angle);
    const lx = dx * c - dy * sn, ly = dx * sn + dy * c;
    return lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h;
  }

  function drawPills(avail) {
    pillBoxes = [];
    ctx.save();
    ctx.font = 'bold 13px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (const offer of Object.values(avail)) {
      const s = N.stations[offer.id];
      const text = fmt(offer.cost) + ' ₽';
      const w = ctx.measureText(text).width + 16, h = 19;
      const p = s.pill;
      let x = s.x + p.dx;
      if (p.align === 'center') x -= w / 2;
      else if (p.align === 'right') x -= w;
      const y = s.y + p.dy - h / 2;
      const can = Game.state.money >= offer.cost;
      ctx.fillStyle = can ? '#1fa45a' : 'rgba(10,25,55,0.85)';
      roundRect(x, y, w, h, 9.5); ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = can ? '#7dffb0' : 'rgba(255,255,255,0.35)';
      ctx.stroke();
      ctx.fillStyle = can ? '#ffffff' : '#c3cde0';
      ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
      pillBoxes.push({ id: offer.id, x, y, w, h });
    }
    ctx.restore();
  }

  function drawSegmentBadges(t) {
    for (const id of Object.keys(Game.state.broken.segments)) {
      const seg = N.segments[id];
      if (seg) drawBadge(seg.mid.x, seg.mid.y, t);
    }
  }

  function drawTrains(t, trains, hover) {
    const blink = Math.sin(t * 8) > 0;
    for (const tr of trains) {
      const line = N.lines[tr.lineId];
      const stopped = !!Game.state.broken.trains[tr.lineId];
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.rotate(tr.angle);
      if (hover && hover.kind === 'train' && hover.lineId === tr.lineId) {
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        roundRect(-14, -7, 28, 14, 6); ctx.fill();
      }
      ctx.fillStyle = stopped ? (blink ? '#ff2d2d' : '#5a1010') : '#f4f7fb';
      ctx.strokeStyle = stopped ? '#ffffff' : 'rgba(10,20,40,0.9)';
      ctx.lineWidth = 1.2;
      roundRect(-10, -3.6, 20, 7.2, 3); ctx.fill(); ctx.stroke();
      if (!stopped) {
        ctx.fillStyle = line.stripe || line.color;
        ctx.fillRect(-8, -1.1, 16, 2.2);
        ctx.fillStyle = '#fff6a8';
        ctx.fillRect(8, -2.4, 1.6, 4.8); // фары
      }
      ctx.restore();
    }
    // значки «!» над остановившимися составами
    const seen = new Set();
    for (const tr of trains) {
      if (!Game.state.broken.trains[tr.lineId] || seen.has(tr.lineId)) continue;
      seen.add(tr.lineId);
      drawBadge(tr.x, tr.y - 16, t);
    }
  }

  function drawBadge(x, y, t) {
    const sc = 1 + 0.15 * Math.sin(t * 7);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.shadowColor = 'rgba(255,0,0,0.8)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ff2d2d';
    circle(0, 0, 9.5); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
  }

  /* ───────────── helpers ───────────── */
  function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
  function poly(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath(); ctx.fill();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ───────────── Кадр ───────────── */
  function render(t, ctxData) {
    const { inc, avail, trains, hover, paused } = ctxData;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.BACKGROUND;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * cam.s, 0, 0, dpr * cam.s, dpr * cam.tx, dpr * cam.ty);

    drawBackground();
    drawSegments(t, inc, hover);
    drawTrains(t, trains, hover);
    drawStations(t, avail, hover);
    drawLabels(avail);
    drawSegmentBadges(t);
    drawPills(avail);

    if (paused) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(5,15,35,0.35)';
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ПАУЗА', cw / 2, ch / 2);
    }
  }

  /* ───────────── Хит-тест ───────────── */
  function hitTest(sx, sy, trains, avail) {
    const p = toMap(sx, sy);
    const tol = px => px * touchK / cam.s;
    const st = Game.state;

    // 1. остановившиеся поезда
    for (const tr of trains) {
      if (st.broken.trains[tr.lineId] && G.dist(p, tr) < Math.max(14, tol(14))) {
        return { kind: 'train', lineId: tr.lineId };
      }
    }
    // 2. ценники
    for (const b of pillBoxes) {
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return { kind: 'station', id: b.id };
    }
    // 3. станции
    let best = null, bestD = Math.min(36, Math.max(15, tol(14)));
    for (const s of Object.values(N.stations)) {
      const d = G.dist(p, s);
      if (d < bestD) { bestD = d; best = s.id; }
    }
    if (best) return { kind: 'station', id: best };
    // 4. значки сломанных перегонов
    for (const id of Object.keys(st.broken.segments)) {
      const seg = N.segments[id];
      if (seg && G.dist(p, seg.mid) < Math.min(30, Math.max(14, tol(14)))) return { kind: 'segment', id };
    }
    // 5. подписи станций
    for (const b of labelBoxes) {
      if (inLabelBox(p, b)) return { kind: 'station', id: b.id };
    }
    // 6. перегоны (построенные)
    let segBest = null, segD = Math.max(9, tol(10));
    for (const seg of Object.values(N.segments)) {
      if (!Game.segmentBuilt(seg)) continue;
      const d = G.distToPolyline(p, seg.points);
      if (d < segD) { segD = d; segBest = seg; }
    }
    if (segBest) {
      if (st.broken.segments[segBest.id]) return { kind: 'segment', id: segBest.id };
      if (st.broken.trains[segBest.line]) return { kind: 'train', lineId: segBest.line };
      return { kind: 'segment', id: segBest.id };
    }
    // 7. полупрозрачный план
    for (const seg of Object.values(N.segments)) {
      if (Game.segmentBuilt(seg)) continue;
      if (G.distToPolyline(p, seg.points) < Math.max(7, tol(8))) return { kind: 'plan', id: seg.id };
    }
    return null;
  }

  return { init, resize, fit, setTouch, render, hitTest, zoomAt, pan, cam, fmt };
})();
