import { PATH_COLLISION_RADIUS } from '../constants/game.ts';
import { COLS, ROWS, tileToWorld, worldToTile, type WorldPoint } from '../data/houseLayout.ts';

interface PathNode {
  c: number;
  r: number;
  g: number;
  f: number;
}

export function findPath(
  blocked: boolean[][],
  sc: number,
  sr: number,
  gc: number,
  gr: number,
): WorldPoint[] {
  if (gc < 0 || gc >= COLS || gr < 0 || gr >= ROWS) return [];
  if (blocked[gr][gc] || (sc === gc && sr === gr)) return [];

  const key = (c: number, r: number): string => `${c},${r}`;
  const open: PathNode[] = [{ c: sc, r: sr, g: 0, f: Math.hypot(gc - sc, gr - sr) }];
  const cameFrom = new Map<string, PathNode>();
  const gScore = new Map<string, number>([[key(sc, sr), 0]]);
  const closed = new Set<string>();
  const dirs: ReadonlyArray<readonly [number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift();
    if (!cur) break;
    if (cur.c === gc && cur.r === gr) {
      const pts: WorldPoint[] = [];
      let trace: PathNode | undefined = cur;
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
      const nc = cur.c + dc;
      const nr = cur.r + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS || blocked[nr][nc]) continue;
      if (dc !== 0 && dr !== 0 && (blocked[cur.r][nc] || blocked[nr][cur.c])) continue;
      const nk = key(nc, nr);
      if (closed.has(nk)) continue;

      const tg = cur.g + (dc !== 0 && dr !== 0 ? 1.414 : 1);
      const prevG = gScore.get(nk);
      if (prevG === undefined || tg < prevG) {
        cameFrom.set(nk, cur);
        gScore.set(nk, tg);
        const h = Math.hypot(gc - nc, gr - nr);
        const existing = open.find((n) => n.c === nc && n.r === nr);
        if (existing) {
          existing.g = tg;
          existing.f = tg + h;
        } else {
          open.push({ c: nc, r: nr, g: tg, f: tg + h });
        }
      }
    }
  }
  return [];
}

export function canStandAt(blocked: boolean[][], wx: number, wz: number): boolean {
  const rad = PATH_COLLISION_RADIUS;
  const corners: ReadonlyArray<readonly [number, number]> = [
    [wx - rad, wz - rad],
    [wx + rad, wz - rad],
    [wx - rad, wz + rad],
    [wx + rad, wz + rad],
  ];
  for (const [px, pz] of corners) {
    const { c, r } = worldToTile(px, pz);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS || blocked[r][c]) return false;
  }
  return true;
}
