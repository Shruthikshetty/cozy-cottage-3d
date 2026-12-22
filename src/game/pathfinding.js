import { COLS, ROWS, tileToWorld, worldToTile } from '../data/houseLayout.js';

export function findPath(blocked, sc, sr, gc, gr) {
  if (gc < 0 || gc >= COLS || gr < 0 || gr >= ROWS) return [];
  if (blocked[gr][gc] || (sc === gc && sr === gr)) return [];

  const key = (c, r) => `${c},${r}`;
  const open = [{ c: sc, r: sr, g: 0, f: Math.hypot(gc - sc, gr - sr) }];
  const cameFrom = new Map();
  const gScore = new Map([[key(sc, sr), 0]]);
  const closed = new Set();
  const dirs = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift();
    if (cur.c === gc && cur.r === gr) {
      const pts = [];
      let trace = cur;
      while (trace) {
        pts.push(tileToWorld(trace.c, trace.r));
        trace = cameFrom.get(key(trace.c, trace.r));
      }
      pts.reverse();
      pts.shift();
      return pts;
    }
    closed.add(key(cur.c, cur.r));

    for (const [dc, dr] of dirs) {
      const nc = cur.c + dc, nr = cur.r + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS || blocked[nr][nc]) continue;
      if (dc !== 0 && dr !== 0 && (blocked[cur.r][nc] || blocked[nr][cur.c])) continue;
      const nk = key(nc, nr);
      if (closed.has(nk)) continue;

      const tg = cur.g + (dc !== 0 && dr !== 0 ? 1.414 : 1);
      if (!gScore.has(nk) || tg < gScore.get(nk)) {
        cameFrom.set(nk, cur);
        gScore.set(nk, tg);
        const h = Math.hypot(gc - nc, gr - nr);
        const existing = open.find((n) => n.c === nc && n.r === nr);
        if (existing) { existing.g = tg; existing.f = tg + h; }
        else open.push({ c: nc, r: nr, g: tg, f: tg + h });
      }
    }
  }
  return [];
}

export function canStandAt(blocked, wx, wz) {
  const rad = 0.28;
  for (const [px, pz] of [[wx-rad, wz-rad],[wx+rad, wz-rad],[wx-rad, wz+rad],[wx+rad, wz+rad]]) {
    const { c, r } = worldToTile(px, pz);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS || blocked[r][c]) return false;
  }
  return true;
}
