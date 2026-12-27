import * as THREE from 'three';
import { cellKey } from './geometry';
import { Cell } from './types';

interface GridPoint {
  x: number;
  y: number;
}

interface DirectedEdge {
  from: GridPoint;
  to: GridPoint;
  used: boolean;
}

/**
 * Partition a block's cells into 4-connected groups that share the SAME color.
 * Each group becomes a single seamless organic slime mesh without visible grid cracks!
 */
export function groupSameColorRegions(
  cells: Cell[],
  cellColors: string[]
): Array<{ color: string; cells: Cell[] }> {
  const idxMap = new Map<string, number>();
  cells.forEach((c, i) => idxMap.set(cellKey(c.x, c.y), i));
  const visited = new Uint8Array(cells.length);
  const groups: Array<{ color: string; cells: Cell[] }> = [];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (let i = 0; i < cells.length; i++) {
    if (visited[i]) continue;
    const color = cellColors[i];
    const queue = [i];
    visited[i] = 1;
    const comp: Cell[] = [];
    while (queue.length) {
      const cur = queue.pop()!;
      comp.push(cells[cur]);
      const c = cells[cur];
      for (const [dx, dy] of dirs) {
        const nb = idxMap.get(cellKey(c.x + dx, c.y + dy));
        if (nb !== undefined && !visited[nb] && cellColors[nb] === color) {
          visited[nb] = 1;
          queue.push(nb);
        }
      }
    }
    groups.push({ color, cells: comp });
  }
  return groups;
}

/** Signed area of a polygon in (sx, sy) where sx = +x, sy = -y */
function signedArea(pts: GridPoint[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area * 0.5;
}

/** Trace closed boundary loops from unit grid cells in (sx = x, sy = -y) CCW outer orientation. */
function traceBoundaryLoops(cells: Cell[], cellSize: number, inset: number): GridPoint[][] {
  const set = new Set(cells.map((c) => cellKey(c.x, c.y)));
  const edges: DirectedEdge[] = [];

  for (const c of cells) {
    const x0 = c.x;
    const x1 = c.x + 1;
    const y0 = c.y;
    const y1 = c.y + 1;
    // Note: in (sx = x, sy = -y), CCW around cell means:
    // bottom (y1): (x0, y1) -> (x1, y1)
    // right  (x1): (x1, y1) -> (x1, y0)
    // top    (y0): (x1, y0) -> (x0, y0)
    // left   (x0): (x0, y0) -> (x0, y1)
    if (!set.has(cellKey(c.x, c.y + 1))) {
      edges.push({ from: { x: x0, y: -y1 }, to: { x: x1, y: -y1 }, used: false });
    }
    if (!set.has(cellKey(c.x + 1, c.y))) {
      edges.push({ from: { x: x1, y: -y1 }, to: { x: x1, y: -y0 }, used: false });
    }
    if (!set.has(cellKey(c.x, c.y - 1))) {
      edges.push({ from: { x: x1, y: -y0 }, to: { x: x0, y: -y0 }, used: false });
    }
    if (!set.has(cellKey(c.x - 1, c.y))) {
      edges.push({ from: { x: x0, y: -y0 }, to: { x: x0, y: -y1 }, used: false });
    }
  }

  const byStart = new Map<string, DirectedEdge[]>();
  for (const e of edges) {
    const k = `${e.from.x},${e.from.y}`;
    const list = byStart.get(k);
    if (list) list.push(e);
    else byStart.set(k, [e]);
  }

  const loops: GridPoint[][] = [];
  for (const startEdge of edges) {
    if (startEdge.used) continue;
    const rawPts: GridPoint[] = [];
    let cur: DirectedEdge | undefined = startEdge;
    let safety = 0;
    while (cur && !cur.used && safety++ < 2000) {
      cur.used = true;
      rawPts.push(cur.from);
      const nextList: DirectedEdge[] = byStart.get(`${cur.to.x},${cur.to.y}`) ?? [];
      if (nextList.length === 0) break;
      const unused: DirectedEdge[] = nextList.filter((n: DirectedEdge) => !n.used);
      if (unused.length === 0) break;
      if (unused.length === 1) {
        cur = unused[0];
      } else {
        // Turn right-most at pinch points to avoid self-crossing loops
        const dx = cur.to.x - cur.from.x;
        const dy = cur.to.y - cur.from.y;
        const rx = dy;
        const ry = -dx;
        unused.sort((a: DirectedEdge, b: DirectedEdge) => {
          const adx = a.to.x - a.from.x;
          const ady = a.to.y - a.from.y;
          const bdx = b.to.x - b.from.x;
          const bdy = b.to.y - b.from.y;
          return bdx * rx + bdy * ry - (adx * rx + ady * ry);
        });
        cur = unused[0];
      }
    }

    // Remove collinear middle vertices so straight edges stay silky smooth!
    const simplified: GridPoint[] = [];
    for (let i = 0; i < rawPts.length; i++) {
      const prev = rawPts[(i - 1 + rawPts.length) % rawPts.length];
      const curr = rawPts[i];
      const next = rawPts[(i + 1) % rawPts.length];
      const dx1 = Math.sign(curr.x - prev.x);
      const dy1 = Math.sign(curr.y - prev.y);
      const dx2 = Math.sign(next.x - curr.x);
      const dy2 = Math.sign(next.y - curr.y);
      if (dx1 !== dx2 || dy1 !== dy2) {
        simplified.push(curr);
      }
    }

    if (simplified.length >= 3) {
      // Scale to world cell units and inset slightly so neighboring blocks don't z-fight
      const offsetPts = simplified.map((p, i) => {
        const prev = simplified[(i - 1 + simplified.length) % simplified.length];
        const next = simplified[(i + 1) % simplified.length];
        const ux = Math.sign(p.x - prev.x);
        const uy = Math.sign(p.y - prev.y);
        const vx = Math.sign(next.x - p.x);
        const vy = Math.sign(next.y - p.y);
        // Inward normal for CCW loop is (-dy, dx)
        const n1x = -uy;
        const n1y = ux;
        const n2x = -vy;
        const n2y = vx;
        return {
          x: p.x * cellSize + (n1x + n2x) * inset,
          y: p.y * cellSize + (n1y + n2y) * inset,
        };
      });
      loops.push(offsetPts);
    }
  }
  return loops;
}

/** Add a rounded-corner polygon path to a THREE.Path or THREE.Shape */
function buildRoundedPath(target: THREE.Path, pts: GridPoint[], radius: number): void {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const len1 = Math.hypot(v1x, v1y) || 1;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y) || 1;

    const r = Math.min(radius, len1 * 0.32, len2 * 0.32);
    const pStart = { x: curr.x + (v1x / len1) * r, y: curr.y + (v1y / len1) * r };
    const pEnd = { x: curr.x + (v2x / len2) * r, y: curr.y + (v2y / len2) * r };

    if (i === 0) {
      target.moveTo(pStart.x, pStart.y);
    } else {
      target.lineTo(pStart.x, pStart.y);
    }
    target.quadraticCurveTo(curr.x, curr.y, pEnd.x, pEnd.y);
  }
  target.closePath();
}

/**
 * Create a seamless rounded-contour 3D ExtrudeGeometry for a connected same-color slime region.
 * Centered horizontally around the full block's bounding box (width, height), with Y from 0..height.
 */
export function buildSmoothSlimeGeometry(
  regionCells: Cell[],
  blockWidth: number,
  blockHeightCells: number,
  cellSize: number,
  height: number,
  options?: {
    cornerRadius?: number;
    bevelSize?: number;
    bevelThickness?: number;
    bevelSegments?: number;
    inset?: number;
    /** 0..1 fraction of height; e.g. 0.25 for top icing/grass cap */
    topOnly?: boolean;
  }
): THREE.BufferGeometry {
  const inset = options?.inset ?? 0.035;
  const cornerRadius = options?.cornerRadius ?? 0.26;
  const bevelSize = options?.bevelSize ?? 0.045;
  const bevelThickness = options?.bevelThickness ?? 0.085;
  const bevelSegments = options?.bevelSegments ?? 4;

  const loops = traceBoundaryLoops(regionCells, cellSize, inset + bevelSize);
  const outerLoops = loops.filter((l) => signedArea(l) > 0);
  const holeLoops = loops.filter((l) => signedArea(l) < 0);

  // Fallback if degenerate
  const mainLoop = outerLoops[0];
  if (!mainLoop) {
    return new THREE.BoxGeometry(cellSize * 0.9, height, cellSize * 0.9);
  }

  const shape = new THREE.Shape();
  buildRoundedPath(shape, mainLoop, cornerRadius);
  for (const h of holeLoops) {
    const holePath = new THREE.Path();
    buildRoundedPath(holePath, h, cornerRadius * 0.7);
    shape.holes.push(holePath);
  }

  const coreDepth = Math.max(0.05, height - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 8,
  });

  // Map (sx = x, sy = -y, sz = depth) -> (x, y = height, z = +y)
  geo.rotateX(-Math.PI / 2);
  geo.translate(
    -(blockWidth * cellSize) / 2,
    bevelThickness,
    -(blockHeightCells * cellSize) / 2
  );
  geo.computeVertexNormals();
  return geo;
}
