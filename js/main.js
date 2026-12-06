/* Точка входа: игровой цикл, ввод мыши/клавиатуры, связь систем. */
(function () {
  'use strict';
  const C = window.MetroConfig;
  const N = window.MetroNetwork;
  const Game = window.MetroGame;
  const Incidents = window.MetroIncidents;
  const Trains = window.MetroTrains;
  const R = window.MetroRenderer;
  const UI = window.MetroUI;
  const fmt = UI.fmt;

  const canvas = document.getElementById('map');
  const hadSave = Game.load();
  R.init(canvas, () => { Trains.reset(); Trains.sync(); });
  Trains.sync();

  let hover = null;
  let mouse = null;          // {x, y, cx, cy} — координаты в канвасе и в окне
  let drag = null;
  let lastTrains = [];
  let lastAvail = {};
  let lastInc = Game.computeIncome();

  /* ── Обработчики ── */
  const handlers = {
    togglePause() { Game.state.paused = !Game.state.paused; Game.save(); },
    setSpeed(v) { Game.state.speed = v; Game.save(); },
    fit() { R.fit(); },
    togglePanel() { document.body.classList.toggle('panel-hidden'); },
    reset() {
      Game.reset();
      Trains.reset();
      Trains.sync();
      UI.toast('Игра начата заново. Удачи в строительстве!', 'ok');
    },
    repair(kind, id) {
      const r = Game.repair(kind, id);
      if (!r.ok) UI.toast(r.msg, 'warn');
    },
  };
  UI.init(handlers);

  /* ── События игры ── */
  Game.on('built', ({ id, offer }) => {
    UI.toast(`🚇 Открыта станция <b>${N.stations[id].name}</b>`, 'ok');
    offer.opens.forEach(l => UI.toast(`🎉 Запущена <b>${N.lines[l].name}</b>! По ней пошли поезда`, 'gold'));
  });
  Game.on('incident', ({ kind, id, cost }) => {
    const t = UI.incidentTitle(kind, id);
    UI.toast(`⚠ <b>${t.t}</b>: ${t.s}. Ремонт ${fmt(cost)} ₽`, 'warn');
  });
  Game.on('repaired', ({ kind, id }) => {
    const t = UI.incidentTitle(kind, id);
    UI.toast(`🔧 Отремонтировано: ${t.s}`, 'ok');
  });
  Game.on('subsidy', ({ amount }) => UI.toast(`🏛 Городская субсидия на ремонт: +${fmt(amount)} ₽`, 'gold'));
  Game.on('completed', () => UI.toast('🏆 Омский метрополитен построен полностью! Поздравляем!', 'gold'));

  /* ── Ввод ── */
  function act(hit) {
    if (!hit) return;
    const st = Game.state;
    if (hit.kind === 'station') {
      if (st.broken.stations[hit.id]) return handlers.repair('station', hit.id);
      if (!Game.isBuilt(hit.id) && lastAvail[hit.id]) {
        const r = Game.build(hit.id);
        if (!r.ok) UI.toast(r.msg, 'warn');
      }
    } else if (hit.kind === 'segment' && st.broken.segments[hit.id]) {
      handlers.repair('segment', hit.id);
    } else if (hit.kind === 'train' && st.broken.trains[hit.lineId]) {
      handlers.repair('train', hit.lineId);
    }
  }

  const isActionable = hit => {
    if (!hit) return false;
    const b = Game.state.broken;
    if (hit.kind === 'station') return !!b.stations[hit.id] || (!Game.isBuilt(hit.id) && !!lastAvail[hit.id]);
    if (hit.kind === 'segment') return !!b.segments[hit.id];
    if (hit.kind === 'train') return !!b.trains[hit.lineId];
    return false;
  };

  function localPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, cx: e.clientX, cy: e.clientY };
  }

  /*
   * Указатели: мышь, перо и мультитач.
   *  1 палец / мышь — перетаскивание карты или тап (клик) по объекту;
   *  2 пальца — щипок для масштаба + перемещение.
   */
  const pointers = new Map();
  let pinch = null;          // {dist, mx, my}
  let gestureMoved = false;  // был ли жест (перетаскивание/щипок) — тогда тап не считается
  let tipTimer = null;

  function pinchState() {
    const [a, b] = [...pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  }

  canvas.addEventListener('pointerdown', e => {
    const p = localPos(e);
    pointers.set(e.pointerId, p);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* синтетические события */ }
    R.setTouch(e.pointerType === 'touch');
    if (pointers.size === 1) {
      gestureMoved = false;
      drag = { x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false };
    } else if (pointers.size === 2) {
      pinch = pinchState();
      gestureMoved = true;
      drag = null;
    }
  });

  canvas.addEventListener('pointermove', e => {
    const p = localPos(e);
    if (e.pointerType === 'mouse') mouse = p;
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, p);
    if (pointers.size >= 2 && pinch) {
      const cur = pinchState();
      R.zoomAt(cur.mx, cur.my, cur.dist / pinch.dist);
      R.pan(cur.mx - pinch.mx, cur.my - pinch.my);
      pinch = cur;
      return;
    }
    if (drag) {
      const thr = e.pointerType === 'touch' ? 10 : 5;
      if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) > thr) {
        drag.moved = true; gestureMoved = true;
        canvas.classList.add('dragging');
        UI.showTooltip(null);
      }
      if (drag.moved) { R.pan(p.x - drag.x, p.y - drag.y); }
      drag.x = p.x; drag.y = p.y;
    }
  });

  function endPointer(e, cancelled) {
    const p = localPos(e);
    const wasTap = !cancelled && pointers.size === 1 && drag && !gestureMoved;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 1) {
      // после щипка продолжаем перетаскивание оставшимся пальцем
      const rest = [...pointers.values()][0];
      drag = { x: rest.x, y: rest.y, sx: rest.x, sy: rest.y, moved: true };
    } else if (pointers.size === 0) {
      drag = null;
      canvas.classList.remove('dragging');
    }
    if (!wasTap) return;
    const hit = R.hitTest(p.x, p.y, lastTrains, lastAvail);
    if (e.pointerType !== 'mouse') {
      // на сенсорных экранах нет наведения — показываем подсказку по тапу
      if (!isActionable(hit)) {
        UI.showTooltip(UI.tooltipHtml(hit, lastInc, lastAvail), p.cx, p.cy);
        clearTimeout(tipTimer);
        tipTimer = setTimeout(() => UI.showTooltip(null), 2500);
      } else {
        UI.showTooltip(null);
      }
    }
    act(hit);
  }
  canvas.addEventListener('pointerup', e => endPointer(e, false));
  canvas.addEventListener('pointercancel', e => endPointer(e, true));
  canvas.addEventListener('pointerleave', e => {
    if (e.pointerType === 'mouse') { mouse = null; hover = null; UI.showTooltip(null); }
  });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const p = localPos(e);
    // ctrlKey — щипок на тачпаде
    const k = e.ctrlKey ? 0.01 : 0.0015;
    R.zoomAt(p.x, p.y, Math.exp(-e.deltaY * k));
  }, { passive: false });
  canvas.addEventListener('dblclick', e => { const p = localPos(e); R.zoomAt(p.x, p.y, 1.6); });
  // Safari: отключаем системный зум страницы жестом
  ['gesturestart', 'gesturechange'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));

  // Кнопки масштаба
  const zoomCenter = f => { const r = canvas.getBoundingClientRect(); R.zoomAt(r.width / 2, r.height / 2, f); };
  document.getElementById('btnZoomIn').onclick = () => zoomCenter(1.4);
  document.getElementById('btnZoomOut').onclick = () => zoomCenter(1 / 1.4);

  // Перерасчёт при любом изменении размера области карты (окно, поворот, панель)
  const ro = new ResizeObserver(() => R.resize());
  ro.observe(document.getElementById('mapWrap'));
  window.addEventListener('keydown', e => {
    if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); handlers.togglePause(); }
    if (e.key === '1') handlers.setSpeed(1);
    if (e.key === '2') handlers.setSpeed(2);
    if (e.key === '+' || e.key === '=') zoomCenter(1.25);
    if (e.key === '-') zoomCenter(0.8);
    if (e.key === '0') R.fit();
  });
  window.addEventListener('beforeunload', () => Game.save());
  document.addEventListener('visibilitychange', () => { if (document.hidden) Game.save(); });

  /* ── Игровой цикл ── */
  let last = performance.now();
  let uiTimer = 0, saveTimer = 0, hoverTimer = 0;

  function frame(now) {
    const realDt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const st = Game.state;
    const dt = st.paused ? 0 : realDt * st.speed;

    if (dt > 0) {
      lastInc = Game.tick(dt);
      Incidents.update();
    } else {
      lastInc = Game.computeIncome();
    }
    Trains.update(dt);
    lastTrains = Trains.positions();
    lastAvail = Game.availableStations();

    hoverTimer += realDt;
    if (mouse && !drag && hoverTimer > 0.08) {
      hoverTimer = 0;
      hover = R.hitTest(mouse.x, mouse.y, lastTrains, lastAvail);
      canvas.classList.toggle('pointer', isActionable(hover));
      UI.showTooltip(UI.tooltipHtml(hover, lastInc, lastAvail), mouse.cx, mouse.cy);
    } else if (drag && drag.moved) {
      UI.showTooltip(null);
    }

    R.render(now / 1000, { inc: lastInc, avail: lastAvail, trains: lastTrains, hover, paused: st.paused });

    uiTimer += realDt;
    if (uiTimer > 0.15) { uiTimer = 0; UI.updateTop(lastInc); UI.updatePanel(lastInc); }
    saveTimer += realDt;
    if (saveTimer > C.BALANCE.autosaveSeconds) { saveTimer = 0; Game.save(); }

    requestAnimationFrame(frame);
  }

  UI.updateTop(lastInc);
  UI.updatePanel(lastInc);
  UI.toast(hadSave ? '💾 Прогресс загружен — продолжаем строительство'
    : '🚇 Добро пожаловать! Стартовая станция «Библиотека им. Пушкина» уже открыта. Стройте дальше!', 'ok');
  requestAnimationFrame(frame);
})();
