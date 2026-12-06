/* DOM-интерфейс: верхняя панель, боковая панель, тултипы, уведомления, модалка. */
window.MetroUI = (function () {
  'use strict';
  const N = window.MetroNetwork;
  const Game = window.MetroGame;
  const $ = id => document.getElementById(id);
  const fmt = v => Math.round(v).toLocaleString('ru-RU');
  const fmtInc = v => (v < 100 ? (Math.round(v * 10) / 10).toLocaleString('ru-RU') : fmt(v));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let incidentsKey = '';

  function init(handlers) {
    $('btnPause').onclick = handlers.togglePause;
    $('btnSpeed1').onclick = () => handlers.setSpeed(1);
    $('btnSpeed2').onclick = () => handlers.setSpeed(2);
    $('btnFit').onclick = handlers.fit;
    $('btnPanel').onclick = handlers.togglePanel;
    $('btnReset').onclick = () => $('modal').classList.remove('hidden');
    $('modalCancel').onclick = () => $('modal').classList.add('hidden');
    $('modalConfirm').onclick = () => { $('modal').classList.add('hidden'); handlers.reset(); };
    $('modal').addEventListener('click', e => { if (e.target.id === 'modal') $('modal').classList.add('hidden'); });
    $('incidentsList').addEventListener('click', e => {
      const btn = e.target.closest('button[data-kind]');
      if (btn) handlers.repair(btn.dataset.kind, btn.dataset.id);
    });
  }

  function incidentTitle(kind, id) {
    if (kind === 'station') return { t: 'Неисправна станция', s: N.stations[id].name };
    if (kind === 'segment') return { t: 'Авария на перегоне', s: N.segments[id].name };
    return { t: 'Сломан состав', s: N.lines[id].name + ' стоит' };
  }

  function updateTop(inc) {
    const st = Game.state;
    $('balance').textContent = fmt(st.money) + ' ₽';
    const el = $('income');
    el.textContent = '+' + fmtInc(inc.total) + ' ₽/сек';
    el.classList.toggle('zero', inc.total <= 0);
    $('stationsCount').textContent = Game.builtCount() + ' / ' + N.totalStations;
    $('btnPause').textContent = st.paused ? '▶ Продолжить' : '⏸ Пауза';
    $('btnSpeed1').classList.toggle('active', st.speed === 1);
    $('btnSpeed2').classList.toggle('active', st.speed === 2);
  }

  function updatePanel(inc) {
    const st = Game.state;
    // ветки
    $('linesList').innerHTML = N.lineOrder.map(l => {
      const line = N.lines[l];
      const info = inc.lines[l];
      const total = line.stations.length;
      const status = !info.open ? (info.built ? 'нужна 2-я станция' : 'не начата')
        : info.stopped ? '<span class="warn">⛔ состав сломан</span>' : 'работает';
      const bg = line.stripe ? `linear-gradient(90deg, ${line.color} 30%, ${line.stripe} 30% 70%, ${line.color} 70%)` : line.color;
      return `<div class="line-row">
        <div class="swatch" style="background:${bg}"></div>
        <div class="line-name">${esc(line.name)}</div>
        <div class="line-income">+${fmtInc(info.income)}/с</div>
        <div class="progress"><div style="width:${info.built / total * 100}%;background:${line.color}"></div></div>
        <div class="line-sub"><span>${info.built} / ${total} станций</span><span>${status}</span></div>
      </div>`;
    }).join('');

    // происшествия (перерисовываем только при изменении набора)
    const b = st.broken;
    const items = [
      ...Object.entries(b.trains).map(([id, v]) => ({ kind: 'train', id, cost: v.cost })),
      ...Object.entries(b.stations).map(([id, v]) => ({ kind: 'station', id, cost: v.cost })),
      ...Object.entries(b.segments).map(([id, v]) => ({ kind: 'segment', id, cost: v.cost })),
    ];
    const key = items.map(i => i.kind + i.id + i.cost).join('|');
    if (key !== incidentsKey) {
      incidentsKey = key;
      $('incidentsList').innerHTML = items.length ? items.map(i => {
        const t = incidentTitle(i.kind, i.id);
        return `<div class="incident">
          <div class="ico">!</div>
          <div class="txt"><div class="ttl">${t.t}</div><div class="sub" title="${esc(t.s)}">${esc(t.s)}</div></div>
          <button class="btn small repair" data-kind="${i.kind}" data-id="${esc(i.id)}" data-cost="${i.cost}">${fmt(i.cost)} ₽</button>
        </div>`;
      }).join('') : '<div class="empty">Всё работает штатно</div>';
    }
    $('incidentsList').querySelectorAll('button[data-cost]').forEach(btn => {
      btn.disabled = st.money < Number(btn.dataset.cost);
    });
    const cnt = $('incCount');
    cnt.textContent = items.length;
    cnt.classList.toggle('zero', items.length === 0);

    const m = Math.floor(st.time / 60), s = Math.floor(st.time % 60);
    $('statsBox').innerHTML =
      `Игровое время: <b>${m} мин ${String(s).padStart(2, '0')} с</b><br>` +
      `Всего заработано: <b>${fmt(st.stats.earned)} ₽</b><br>` +
      `Поломок: <b>${st.stats.incidents}</b>, отремонтировано: <b>${st.stats.repaired}</b>`;
  }

  /* ── Тултип ── */
  function tooltipHtml(hit, inc, avail) {
    const st = Game.state;
    if (!hit) return null;
    if (hit.kind === 'station') {
      const s = N.stations[hit.id];
      const lines = s.lines.map(l => N.lines[l].name).join(', ');
      if (st.broken.stations[hit.id]) {
        const c = st.broken.stations[hit.id].cost;
        return `<div class="tt-title">⚠ ${esc(s.name)}</div>
          <div class="tt-bad">Станция неисправна и не приносит доход</div>
          <div>Ремонт: <b class="${st.money >= c ? 'tt-ok' : 'tt-bad'}">${fmt(c)} ₽</b></div>
          <div class="tt-hint">Кликните, чтобы отремонтировать</div>`;
      }
      if (Game.isBuilt(hit.id)) {
        return `<div class="tt-title">${esc(s.name)}</div>
          <div class="tt-muted">${esc(lines)}</div>
          <div>Доход станции: <span class="tt-ok">+${fmtInc(inc.stations[hit.id] || 0)} ₽/сек</span></div>`;
      }
      const offer = avail[hit.id];
      if (offer) {
        const opens = offer.opens.length
          ? `<div>Открывает: <b>${esc(offer.opens.map(l => N.lines[l].name).join(', '))}</b></div>` : '';
        return `<div class="tt-title">${esc(s.name)}</div>
          <div class="tt-muted">${esc(lines)}${s.interchange ? ' · пересадка' : ''}</div>
          <div>Стоимость постройки: <b class="${st.money >= offer.cost ? 'tt-ok' : 'tt-bad'}">${fmt(offer.cost)} ₽</b></div>
          <div>Прирост дохода: <span class="tt-ok">+${fmtInc(offer.gain)} ₽/сек</span></div>${opens}
          <div class="tt-hint">${st.money >= offer.cost ? 'Кликните, чтобы построить' : 'Не хватает ' + fmt(offer.cost - st.money) + ' ₽'}</div>`;
      }
      return `<div class="tt-title">${esc(s.name)}</div>
        <div class="tt-muted">План строительства · ${esc(lines)}</div>
        <div class="tt-hint">Сначала постройте соседнюю станцию</div>`;
    }
    if (hit.kind === 'segment') {
      const seg = N.segments[hit.id];
      const br = st.broken.segments[hit.id];
      if (br) {
        return `<div class="tt-title">⚠ Перегон ${esc(seg.name)}</div>
          <div class="tt-bad">Участок вышел из строя</div>
          <div>Ремонт: <b class="${st.money >= br.cost ? 'tt-ok' : 'tt-bad'}">${fmt(br.cost)} ₽</b></div>
          <div class="tt-hint">Кликните, чтобы отремонтировать</div>`;
      }
      return `<div class="tt-title">Перегон ${esc(seg.name)}</div>
        <div class="tt-muted">${esc(N.lines[seg.line].name)}</div>
        <div>Доход: <span class="tt-ok">+${fmtInc(inc.segments[hit.id] || 0)} ₽/сек</span></div>`;
    }
    if (hit.kind === 'train') {
      const br = st.broken.trains[hit.lineId];
      if (!br) return null;
      return `<div class="tt-title">⚠ Сломан состав</div>
        <div class="tt-bad">${esc(N.lines[hit.lineId].name)} полностью остановлена</div>
        <div>Ремонт: <b class="${st.money >= br.cost ? 'tt-ok' : 'tt-bad'}">${fmt(br.cost)} ₽</b></div>
        <div class="tt-hint">Кликните, чтобы отремонтировать</div>`;
    }
    if (hit.kind === 'plan') {
      const seg = N.segments[hit.id];
      return `<div class="tt-title">${esc(seg.name)}</div><div class="tt-muted">План строительства</div>`;
    }
    return null;
  }

  function showTooltip(html, x, y) {
    const tt = $('tooltip');
    if (!html) { tt.classList.add('hidden'); return; }
    tt.innerHTML = html;
    tt.classList.remove('hidden');
    const r = tt.getBoundingClientRect();
    let left = x + 16, top = y + 16;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 12;
    if (top + r.height > window.innerHeight - 8) top = y - r.height - 12;
    tt.style.left = left + 'px';
    tt.style.top = top + 'px';
  }

  function toast(text, type) {
    const box = $('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.innerHTML = text;
    box.appendChild(el);
    while (box.children.length > 5) box.removeChild(box.firstChild);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, 4500);
  }

  return { init, updateTop, updatePanel, tooltipHtml, showTooltip, toast, incidentTitle, fmt };
})();
