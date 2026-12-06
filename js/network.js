/*
 * Топология сети, построенная из конфига: станции ↔ ветки, перегоны, полилинии.
 * Геометрия пересчитывается при смене раскладки (вертикальная / горизонтальная).
 */
window.MetroNetwork = (function () {
  'use strict';
  const C = window.MetroConfig;
  const G = window.MetroGeometry;

  const stations = {};
  for (const [id, s] of Object.entries(C.STATIONS)) {
    stations[id] = Object.assign({ id, lines: [], income: C.BALANCE.stationIncome }, s);
    stations[id].base = { x: s.x, y: s.y, lbl: s.lbl, pill: s.pill };
    stations[id].name = s.label.replace('\n', ' ');
  }

  const lines = {};
  const segments = {};
  const lineSegments = {};

  for (const cfg of C.LINES) {
    const line = Object.assign({}, cfg);
    lines[line.id] = line;
    lineSegments[line.id] = [];
    line.stations.forEach(id => {
      if (!stations[id]) throw new Error('Неизвестная станция в конфиге: ' + id);
      stations[id].lines.push(line.id);
    });
    for (let i = 0; i < line.stations.length - 1; i++) {
      const a = line.stations[i], b = line.stations[i + 1];
      const seg = {
        id: line.id + ':' + a + '-' + b, line: line.id, a, b, index: i,
        name: stations[a].name + ' — ' + stations[b].name,
      };
      segments[seg.id] = seg;
      lineSegments[line.id].push(seg);
    }
  }

  for (const s of Object.values(stations)) {
    s.primary = C.LABEL_PRIORITY.find(l => s.lines.includes(l)) || s.lines[0];
    s.interchange = s.lines.length > 1;
  }

  const api = {
    stations, lines, segments, lineSegments,
    lineOrder: C.LINES.map(l => l.id),
    stationIds: Object.keys(stations),
    totalStations: Object.keys(stations).length,
    layoutName: null,
    layout: null,
  };

  /** Применить раскладку: пересчитать координаты, подписи и полилинии. */
  api.applyLayout = function (name) {
    const L = C.LAYOUTS[name];
    api.layoutName = name;
    api.layout = L;
    const tr = (x, y) => (L.transpose ? { x: y, y: x } : { x, y });

    for (const s of Object.values(stations)) {
      const p = tr(s.base.x, s.base.y);
      s.x = p.x; s.y = p.y;
      const ov = (L.stations || {})[s.id] || {};
      if (L.transpose) {
        const dir = (L.lineLabels || {})[s.primary] || 'up';
        s.lbl = ov.lbl || { diag: dir };
        if (s.lbl.diag) {
          s.pill = ov.pill || { dx: 0, dy: s.lbl.diag === 'up' ? 24 : -24, align: 'center' };
        } else {
          s.pill = ov.pill || { dx: 22, dy: 22, align: 'left' };
        }
      } else {
        s.lbl = s.base.lbl || { dx: 22, dy: 0, align: 'left' };
        s.pill = s.base.pill ? Object.assign({ align: 'left' }, s.base.pill) : null;
      }
      const oneLine = s.lbl.diag || s.lbl.oneLine;
      s.labelLines = oneLine ? [s.name] : s.label.split('\n');
      if (!s.pill) s.pill = { dx: 22, dy: s.labelLines.length > 1 ? 36 : 22, align: 'left' };
    }

    for (const line of Object.values(lines)) {
      const pts = [];
      const stIdx = [];
      line.stations.forEach((id, i) => {
        const s = stations[id];
        if (i > 0) {
          const prev = stations[line.stations[i - 1]];
          const via = (line.via || {})[prev.id + '>' + id];
          if (via) {
            const anchors = [{ x: prev.x, y: prev.y }]
              .concat(via.map(v => tr(v.corner[0], v.corner[1])))
              .concat([{ x: s.x, y: s.y }]);
            via.forEach((v, k) => pts.push(...G.cornerPoints(anchors[k], anchors[k + 1], anchors[k + 2], v.r)));
          }
        }
        stIdx.push(pts.length);
        pts.push({ x: s.x, y: s.y });
      });
      line.path = pts;
      line.stIdx = stIdx;
      lineSegments[line.id].forEach((seg, i) => {
        seg.points = pts.slice(stIdx[i], stIdx[i + 1] + 1);
        const path = G.makePath(seg.points);
        seg.mid = G.pointAt(path, path.length / 2);
      });
    }
  };

  /** Соседи станции вдоль ветки. */
  api.neighbors = function (id, lineId) {
    const list = lines[lineId].stations;
    const i = list.indexOf(id);
    const res = [];
    if (i > 0) res.push(list[i - 1]);
    if (i >= 0 && i < list.length - 1) res.push(list[i + 1]);
    return res;
  };

  api.applyLayout('portrait');
  return api;
})();
