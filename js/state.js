/* Состояние игры, экономика и сохранение в localStorage. */
window.MetroGame = (function () {
  'use strict';
  const C = window.MetroConfig;
  const N = window.MetroNetwork;
  const B = C.BALANCE;
  const SAVE_KEY = 'omskMetroTycoon.save.v1';

  const listeners = {};
  let builtSet = new Set();

  const round10 = v => Math.max(10, Math.round(v / 10) * 10);

  function createInitialState() {
    return {
      version: 1,
      money: B.startMoney,
      time: 0,
      speed: 1,
      paused: false,
      built: [B.startStation],
      broken: { stations: {}, segments: {}, trains: {} },
      nextIncidentAt: B.incidents.firstDelay,
      stats: { earned: 0, spent: 0, incidents: 0, repaired: 0, subsidies: 0 },
      completed: false,
    };
  }

  const Game = {
    state: createInitialState(),

    on(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    emit(type, payload) { (listeners[type] || []).forEach(fn => fn(payload)); },

    refresh() { builtSet = new Set(this.state.built); },
    isBuilt(id) { return builtSet.has(id); },
    builtCount() { return builtSet.size; },

    /** Построенные станции ветки (по порядку). Сеть — дерево, поэтому они идут подряд. */
    lineBuilt(lineId, set) {
      set = set || builtSet;
      return N.lines[lineId].stations.filter(id => set.has(id));
    },
    segmentBuilt(seg, set) {
      set = set || builtSet;
      return set.has(seg.a) && set.has(seg.b);
    },
    lineOpen(lineId, set) {
      return N.lineSegments[lineId].some(s => this.segmentBuilt(s, set));
    },

    /**
     * Расчёт дохода. extra позволяет посчитать гипотетическое состояние:
     *  { station, segment, train } — дополнительно сломанный объект,
     *  { addStation } — дополнительно построенная станция.
     */
    computeIncome(extra) {
      extra = extra || {};
      const st = this.state;
      let set = builtSet;
      if (extra.addStation) { set = new Set(builtSet); set.add(extra.addStation); }
      const brokenSt = id => !!st.broken.stations[id] || extra.station === id;
      const brokenSeg = id => !!st.broken.segments[id] || extra.segment === id;
      const brokenTr = id => !!st.broken.trains[id] || extra.train === id;

      const res = { total: 0, lines: {}, stations: {}, segments: {} };
      for (const lineId of N.lineOrder) {
        const segs = N.lineSegments[lineId].filter(s => this.segmentBuilt(s, set));
        const open = segs.length > 0;
        const stopped = open && brokenTr(lineId);
        const info = { open, stopped, segCount: segs.length, built: this.lineBuilt(lineId, set).length, income: 0 };
        if (open && !stopped) {
          const mult = 1 + B.lineLengthBonus * (segs.length - 1);
          for (const s of segs) {
            const v = brokenSeg(s.id) ? 0 : B.segmentIncome * mult;
            res.segments[s.id] = v;
            info.income += v;
          }
        }
        res.lines[lineId] = info;
        res.total += info.income;
      }
      for (const id of set) {
        const s = N.stations[id];
        let v = 0;
        if (!brokenSt(id)) {
          const openLines = s.lines.filter(l => res.lines[l].open);
          const works = openLines.length === 0 || openLines.some(l => !res.lines[l].stopped);
          v = works ? s.income : 0;
        }
        res.stations[id] = v;
        res.total += v;
        // доход станции приписываем её основной ветке (для панели)
        const owner = s.lines.find(l => res.lines[l].open && !res.lines[l].stopped) || s.primary;
        res.lines[owner].income += v;
      }
      return res;
    },

    /** Станции, доступные для постройки: соседи построенных вдоль веток. */
    availableStations() {
      const map = new Map();
      for (const id of builtSet) {
        for (const l of N.stations[id].lines) {
          for (const nb of N.neighbors(id, l)) {
            if (builtSet.has(nb)) continue;
            if (!map.has(nb)) map.set(nb, new Set());
            map.get(nb).add(l);
          }
        }
      }
      const res = {};
      for (const [id, via] of map) res[id] = this.stationOffer(id, via);
      return res;
    },

    stationOffer(id, via) {
      const s = N.stations[id];
      let cost = B.baseStationCost * Math.pow(B.costGrowth, builtSet.size - 1);
      if (s.interchange) cost *= B.interchangeCostMult;
      const opens = [];
      let fee = 0;
      for (const l of via) {
        if (!this.lineOpen(l)) { opens.push(l); fee += N.lines[l].openFee || 0; }
      }
      cost = round10(cost + fee);
      const gain = this.computeIncome({ addStation: id }).total - this.computeIncome().total;
      return { id, cost, via: [...via], opens, gain };
    },

    minRepairCost() {
      const b = this.state.broken;
      const all = [...Object.values(b.stations), ...Object.values(b.segments), ...Object.values(b.trains)];
      return all.length ? Math.min(...all.map(x => x.cost)) : 0;
    },

    build(id) {
      const offer = this.availableStations()[id];
      if (!offer) return { ok: false, msg: 'Станция пока недоступна для строительства' };
      const st = this.state;
      if (st.money < offer.cost) return { ok: false, msg: 'Недостаточно средств' };
      // Защита от софтлока: не даём потратить последние деньги, если доход останется нулевым
      const after = this.computeIncome({ addStation: id }).total;
      const minRep = this.minRepairCost();
      if (after <= 0 && st.money - offer.cost < minRep) {
        return { ok: false, msg: 'Сначала почините сеть — иначе не останется денег на ремонт' };
      }
      st.money -= offer.cost;
      st.stats.spent += offer.cost;
      st.built.push(id);
      this.refresh();
      this.emit('built', { id, offer });
      if (!st.completed && builtSet.size === N.totalStations) {
        st.completed = true;
        this.emit('completed');
      }
      this.save();
      return { ok: true };
    },

    repairCostFor(kind, id) {
      const R = B.repair;
      const now = this.computeIncome().total;
      const extra = {}; extra[kind] = id;
      const lost = Math.max(0, now - this.computeIncome(extra).total);
      const growth = 1 + R.networkGrowth * builtSet.size;
      if (kind === 'train') return round10(R.trainBase * growth + lost * R.trainLostIncomeSeconds);
      const base = kind === 'station' ? R.stationBase : R.segmentBase;
      return round10(base * growth + lost * R.lostIncomeSeconds);
    },

    brokenBucket(kind) {
      return kind === 'station' ? this.state.broken.stations
        : kind === 'segment' ? this.state.broken.segments : this.state.broken.trains;
    },

    repair(kind, id) {
      const bucket = this.brokenBucket(kind);
      const item = bucket[id];
      if (!item) return { ok: false, msg: 'Объект исправен' };
      if (this.state.money < item.cost) return { ok: false, msg: 'Недостаточно средств для ремонта' };
      this.state.money -= item.cost;
      this.state.stats.spent += item.cost;
      this.state.stats.repaired++;
      delete bucket[id];
      this.emit('repaired', { kind, id });
      this.save();
      return { ok: true };
    },

    incidentCount() {
      const b = this.state.broken;
      return Object.keys(b.stations).length + Object.keys(b.segments).length + Object.keys(b.trains).length;
    },

    /** Шаг экономики (dt — игровые секунды). */
    tick(dt) {
      const st = this.state;
      const inc = this.computeIncome();
      st.money += inc.total * dt;
      st.stats.earned += inc.total * dt;
      st.time += dt;
      // Аварийная страховка: если доход нулевой и денег не хватает на самый дешёвый ремонт
      if (inc.total <= 0 && this.incidentCount() > 0) {
        const need = this.minRepairCost();
        if (st.money < need) {
          const grant = need - st.money;
          st.money = need;
          st.stats.subsidies += grant;
          this.emit('subsidy', { amount: grant });
        }
      }
      return inc;
    },

    /* ───── Сохранение ───── */
    save() {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.state)); } catch (e) { /* приватный режим */ }
    },

    load() {
      let raw = null;
      try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { raw = null; }
      if (!raw) { this.state = createInitialState(); this.refresh(); return false; }
      try {
        const data = JSON.parse(raw);
        const fresh = createInitialState();
        const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
        const st = {
          version: 1,
          money: Math.max(0, num(data.money, fresh.money)),
          time: Math.max(0, num(data.time, 0)),
          speed: data.speed === 2 ? 2 : 1,
          paused: !!data.paused,
          built: Array.isArray(data.built) ? [...new Set(data.built.filter(id => N.stations[id]))] : fresh.built,
          broken: { stations: {}, segments: {}, trains: {} },
          nextIncidentAt: num(data.nextIncidentAt, fresh.nextIncidentAt),
          stats: Object.assign(fresh.stats, data.stats || {}),
          completed: !!data.completed,
        };
        if (!st.built.includes(B.startStation)) st.built.unshift(B.startStation);
        const b = data.broken || {};
        const set = new Set(st.built);
        for (const [id, v] of Object.entries(b.stations || {})) if (set.has(id) && v) st.broken.stations[id] = { cost: num(v.cost, 100), at: num(v.at, 0) };
        for (const [id, v] of Object.entries(b.segments || {})) {
          const seg = N.segments[id];
          if (seg && set.has(seg.a) && set.has(seg.b) && v) st.broken.segments[id] = { cost: num(v.cost, 100), at: num(v.at, 0) };
        }
        for (const [id, v] of Object.entries(b.trains || {})) if (N.lines[id] && v) st.broken.trains[id] = { cost: num(v.cost, 150), at: num(v.at, 0) };
        this.state = st;
        this.refresh();
        return true;
      } catch (e) {
        this.state = createInitialState();
        this.refresh();
        return false;
      }
    },

    reset() {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
      this.state = createInitialState();
      this.refresh();
      this.save();
      this.emit('reset');
    },
  };

  Game.refresh();
  return Game;
})();
