/* Геометрические утилиты для полилиний: длины, смещение путей, интерполяция. */
window.MetroGeometry = (function () {
  'use strict';

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  /** Скругление угла: квадратичная кривая Безье от A через угол C к B. */
  function cornerPoints(A, C, B, r, steps) {
    steps = steps || 12;
    const da = dist(A, C), db = dist(B, C);
    r = Math.min(r, da * 0.9, db * 0.9);
    const p1 = { x: C.x + (A.x - C.x) / da * r, y: C.y + (A.y - C.y) / da * r };
    const p2 = { x: C.x + (B.x - C.x) / db * r, y: C.y + (B.y - C.y) / db * r };
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, u = 1 - t;
      pts.push({
        x: u * u * p1.x + 2 * u * t * C.x + t * t * p2.x,
        y: u * u * p1.y + 2 * u * t * C.y + t * t * p2.y,
      });
    }
    return pts;
  }

  function makePath(points) {
    const cum = [0];
    for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + dist(points[i - 1], points[i]));
    return { points, cum, length: cum[cum.length - 1] };
  }

  /** Точка и угол на пути по длине дуги s. */
  function pointAt(path, s) {
    const { points, cum, length } = path;
    if (points.length === 1) return { x: points[0].x, y: points[0].y, angle: 0 };
    s = Math.max(0, Math.min(length, s));
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid; else hi = mid;
    }
    const a = points[lo], b = points[hi];
    const segLen = cum[hi] - cum[lo] || 1;
    const t = (s - cum[lo]) / segLen;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  function unit(dx, dy) {
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
  }
  const normalOf = (a, b) => { const u = unit(b.x - a.x, b.y - a.y); return { x: -u.y, y: u.x }; };

  /** Параллельная полилиния на расстоянии d (со стыками «митра»). */
  function offset(points, d) {
    const n = points.length;
    const out = [];
    for (let i = 0; i < n; i++) {
      let nx, ny;
      if (i === 0) { const m = normalOf(points[0], points[1]); nx = m.x; ny = m.y; }
      else if (i === n - 1) { const m = normalOf(points[n - 2], points[n - 1]); nx = m.x; ny = m.y; }
      else {
        const m1 = normalOf(points[i - 1], points[i]);
        const m2 = normalOf(points[i], points[i + 1]);
        const avg = unit(m1.x + m2.x, m1.y + m2.y);
        const cos = Math.max(0.5, avg.x * m1.x + avg.y * m1.y);
        nx = avg.x / cos; ny = avg.y / cos;
      }
      out.push({ x: points[i].x + nx * d, y: points[i].y + ny * d });
    }
    return out;
  }

  function distToSegment(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }

  function distToPolyline(p, pts) {
    let best = Infinity;
    for (let i = 1; i < pts.length; i++) best = Math.min(best, distToSegment(p, pts[i - 1], pts[i]));
    return best;
  }

  /** Полуэллипс разворота: от C+n*r до C-n*r, вылетая вперёд по t на ext. */
  function turnaround(C, n, t, r, ext, steps) {
    steps = steps || 10;
    const pts = [];
    for (let i = 1; i < steps; i++) {
      const th = Math.PI * i / steps;
      pts.push({
        x: C.x + n.x * r * Math.cos(th) + t.x * ext * Math.sin(th),
        y: C.y + n.y * r * Math.cos(th) + t.y * ext * Math.sin(th),
      });
    }
    return pts;
  }

  return { dist, cornerPoints, makePath, pointAt, offset, normalOf, unit, distToPolyline, turnaround };
})();
