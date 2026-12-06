/* Рандомайзер происшествий с защитой от софтлока. */
window.MetroIncidents = (function () {
  'use strict';
  const C = window.MetroConfig;
  const N = window.MetroNetwork;
  const Game = window.MetroGame;
  const I = C.BALANCE.incidents;

  const rand = (a, b) => a + Math.random() * (b - a);
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /**
   * Безопасна ли поломка?
   * Правило: после поломки у игрока должен оставаться доход > 0,
   * ЛИБО денег на балансе уже хватает на ремонт этой поломки.
   */
  function isSafe(kind, id, cost) {
    const extra = {}; extra[kind] = id;
    const incomeAfter = Game.computeIncome(extra).total;
    if (incomeAfter > 0) return true;
    // доход упадёт до нуля — допустимо, только если хватает и на эту, и на уже висящие поломки
    const b = Game.state.broken;
    const pending = [...Object.values(b.stations), ...Object.values(b.segments), ...Object.values(b.trains)]
      .reduce((s, x) => s + x.cost, 0);
    return Game.state.money >= cost + pending;
  }

  function candidates(kind) {
    const st = Game.state;
    if (kind === 'train') {
      const inc = Game.computeIncome();
      return N.lineOrder.filter(l => inc.lines[l].open && !st.broken.trains[l]);
    }
    if (kind === 'station') return st.built.filter(id => !st.broken.stations[id]);
    return Object.values(N.segments).filter(s => Game.segmentBuilt(s) && !st.broken.segments[s.id]).map(s => s.id);
  }

  function tryIncident() {
    if (Game.incidentCount() >= I.maxActive) return false;
    const r = Math.random();
    const kinds = r < I.trainChance ? ['train', 'station', 'segment']
      : (Math.random() < I.stationShare ? ['station', 'segment', 'train'] : ['segment', 'station', 'train']);
    for (const kind of kinds) {
      for (const id of shuffle(candidates(kind))) {
        const cost = Game.repairCostFor(kind, id);
        if (!isSafe(kind, id, cost)) continue;
        Game.brokenBucket(kind)[id] = { cost, at: Game.state.time };
        Game.state.stats.incidents++;
        Game.emit('incident', { kind, id, cost });
        Game.save();
        return true;
      }
    }
    return false;
  }

  function update() {
    const st = Game.state;
    if (st.time >= st.nextIncidentAt) {
      tryIncident();
      st.nextIncidentAt = st.time + rand(I.minInterval, I.maxInterval);
    }
  }

  return { update, tryIncident, isSafe };
})();
