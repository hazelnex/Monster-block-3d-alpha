import * as THREE from 'three';
import { cellKey } from './geometry';
import { Cell, CutEdgeMarker } from './types';

interface GridPoint {
  x: number;
  y: number;
  rawX?: number;
  rawY?: number;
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
      const offsetPts = simplified.map((p, i) => {
        const prev = simplified[(i - 1 + simplified.length) % simplified.length];
        const next = simplified[(i + 1) % simplified.length];
        const ux = Math.sign(p.x - prev.x);
        const uy = Math.sign(p.y - prev.y);
        const vx = Math.sign(next.x - p.x);
        const vy = Math.sign(next.y - p.y);
        const n1x = -uy;
        const n1y = ux;
        const n2x = -vy;
        const n2y = vx;
        return {
          x: p.x * cellSize + (n1x + n2x) * inset,
          y: p.y * cellSize + (n1y + n2y) * inset,
          rawX: p.x,
          rawY: p.y,
        };
      });
      loops.push(offsetPts);
    }
  }
  return loops;
}

/** True if polygon vertex sits on any sliced edge line (keeps cut corners crisp instead of rounded!). */
function isPointOnCutEdge(p: GridPoint, cutEdges: CutEdgeMarker[]): boolean {
  if (!cutEdges.length || p.rawX === undefined || p.rawY === undefined) return false;
  const gx = p.rawX;
  const gy = -p.rawY; // back to grid Y
  for (const ce of cutEdges) {
    if (ce.side === 'right' && gx === ce.x + 1 && gy >= ce.y && gy <= ce.y + 1) return true;
    if (ce.side === 'left' && gx === ce.x && gy >= ce.y && gy <= ce.y + 1) return true;
    if (ce.side === 'bottom' && gy === ce.y + 1 && gx >= ce.x && gx <= ce.x + 1) return true;
    if (ce.side === 'top' && gy === ce.y && gx >= ce.x && gx <= ce.x + 1) return true;
  }
  return false;
}

/** Add a rounded-corner polygon path to a THREE.Path or THREE.Shape (sharp corners on cut edges!). */
function buildRoundedPath(
  target: THREE.Path,
  pts: GridPoint[],
  radius: number,
  cutEdges: CutEdgeMarker[] = []
): void {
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

    const onCut = isPointOnCutEdge(curr, cutEdges);
    const r = onCut ? 0 : Math.min(radius, len1 * 0.32, len2 * 0.32);

    if (r <= 0.001) {
      if (i === 0) target.moveTo(curr.x, curr.y);
      else target.lineTo(curr.x, curr.y);
      continue;
    }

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
 * Clamp sliced side walls completely flat inside a non-indexed BufferGeometry and bake
 * flush UV-mapped marbled meat cross-section quads directly into material group 1!
 * Zero protruding extra boxes, zero floating lips, zero z-fighting.
 */
function bakeFlushCutWalls(
  geo: THREE.BufferGeometry,
  cutEdges: CutEdgeMarker[],
  blockWidth: number,
  blockHeightCells: number,
  cellSize: number,
  height: number,
  cutInset: number,
  emitMeatFaces: boolean,
  edgePad: number
): THREE.BufferGeometry {
  const srcPos = geo.getAttribute('position') as THREE.BufferAttribute;
  const srcNorm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const srcUv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const ox = -(blockWidth * cellSize) / 2;
  const oz = -(blockHeightCells * cellSize) / 2;

  const triCount = Math.floor(srcPos.count / 3);
  const posArr = new Float32Array(srcPos.array);
  const normArr = new Float32Array(srcNorm.array);
  const uvArr = new Float32Array(srcUv.array);

  const eps = 0.004;

  // 1. Clamp vertices belonging to each sliced cell edge straight onto its razor-flat cut plane
  const planes = cutEdges.map((ce) => {
    const isVert = ce.side === 'left' || ce.side === 'right';
    const sign = ce.side === 'right' || ce.side === 'bottom' ? 1 : -1;
    const planeVal = isVert
      ? ox + (ce.x + (sign > 0 ? 1 : 0)) * cellSize - sign * cutInset
      : oz + (ce.y + (sign > 0 ? 1 : 0)) * cellSize - sign * cutInset;
    const spanMin = isVert ? oz + ce.y * cellSize : ox + ce.x * cellSize;
    const spanMax = spanMin + cellSize;
    return { ce, isVert, sign, planeVal, spanMin, spanMax };
  });

  for (let v = 0; v < srcPos.count; v++) {
    const x = posArr[v * 3];
    const z = posArr[v * 3 + 2];
    for (const pl of planes) {
      if (pl.isVert) {
        if (z < pl.spanMin - 0.12 || z > pl.spanMax + 0.12) continue;
        if ((pl.sign > 0 && x > pl.planeVal) || (pl.sign < 0 && x < pl.planeVal)) {
          posArr[v * 3] = pl.planeVal;
        }
      } else {
        if (x < pl.spanMin - 0.12 || x > pl.spanMax + 0.12) continue;
        if ((pl.sign > 0 && z > pl.planeVal) || (pl.sign < 0 && z < pl.planeVal)) {
          posArr[v * 3 + 2] = pl.planeVal;
        }
      }
    }
  }

  // 2. Partition triangles: drop triangles flattened completely onto any cut plane when emitting meat quads
  const slimePos: number[] = [];
  const slimeNorm: number[] = [];
  const slimeUv: number[] = [];

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const i1 = i0 + 1;
    const i2 = i0 + 2;

    const x0 = posArr[i0 * 3], y0 = posArr[i0 * 3 + 1], z0 = posArr[i0 * 3 + 2];
    const x1 = posArr[i1 * 3], y1 = posArr[i1 * 3 + 1], z1 = posArr[i1 * 3 + 2];
    const x2 = posArr[i2 * 3], y2 = posArr[i2 * 3 + 1], z2 = posArr[i2 * 3 + 2];

    // Skip degenerate zero-area triangles created by vertex clamping
    const ax = x1 - x0, ay = y1 - y0, az = z1 - z0;
    const bx = x2 - x0, by = y2 - y0, bz = z2 - z0;
    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;
    if (cx * cx + cy * cy + cz * cz < 1e-10) continue;

    if (emitMeatFaces) {
      let onCutPlane = false;
      const midX = (x0 + x1 + x2) / 3;
      const midZ = (z0 + z1 + z2) / 3;
      for (const pl of planes) {
        if (pl.isVert) {
          if (midZ < pl.spanMin - 0.1 || midZ > pl.spanMax + 0.1) continue;
          if (
            Math.abs(x0 - pl.planeVal) < eps &&
            Math.abs(x1 - pl.planeVal) < eps &&
            Math.abs(x2 - pl.planeVal) < eps
          ) {
            onCutPlane = true;
            break;
          }
        } else {
          if (midX < pl.spanMin - 0.1 || midX > pl.spanMax + 0.1) continue;
          if (
            Math.abs(z0 - pl.planeVal) < eps &&
            Math.abs(z1 - pl.planeVal) < eps &&
            Math.abs(z2 - pl.planeVal) < eps
          ) {
            onCutPlane = true;
            break;
          }
        }
      }
      if (onCutPlane) continue;
    }

    slimePos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
    slimeNorm.push(
      normArr[i0 * 3], normArr[i0 * 3 + 1], normArr[i0 * 3 + 2],
      normArr[i1 * 3], normArr[i1 * 3 + 1], normArr[i1 * 3 + 2],
      normArr[i2 * 3], normArr[i2 * 3 + 1], normArr[i2 * 3 + 2]
    );
    slimeUv.push(
      uvArr[i0 * 2], uvArr[i0 * 2 + 1],
      uvArr[i1 * 2], uvArr[i1 * 2 + 1],
      uvArr[i2 * 2], uvArr[i2 * 2 + 1]
    );
  }

  const meatPos: number[] = [];
  const meatNorm: number[] = [];
  const meatUv: number[] = [];

  if (emitMeatFaces) {
    // Emit one razor-flush, outward-facing UV-mapped quad directly on the sliced plane for each cut edge!
    const yLo = 0;
    const yHi = height;
    const pCellSet = new Set(cutEdges.map((ce) => `${ce.x},${ce.y},${ce.side}`));
    for (const pl of planes) {
      const { ce, isVert, sign, planeVal, spanMin, spanMax } = pl;
      // Don't pad along edges where an adjacent cell shares the exact same sliced side
      const hasPrev = isVert
        ? pCellSet.has(`${ce.x},${ce.y - 1},${ce.side}`)
        : pCellSet.has(`${ce.x - 1},${ce.y},${ce.side}`);
      const hasNext = isVert
        ? pCellSet.has(`${ce.x},${ce.y + 1},${ce.side}`)
        : pCellSet.has(`${ce.x + 1},${ce.y},${ce.side}`);
      const s0 = spanMin + (hasPrev ? 0 : edgePad);
      const s1 = spanMax - (hasNext ? 0 : edgePad);

      // Push outward only by 0.002m (2mm!) to prevent software/16-bit depth fighting while staying 100% flush
      const pv = planeVal + sign * 0.002;

      if (isVert) {
        // Normal = (+sign, 0, 0)
        const nx = sign;
        if (sign > 0) {
          // +X face (CCW viewed from +X): (pv,yLo,s1) -> (pv,yLo,s0) -> (pv,yHi,s0) -> (pv,yHi,s1)
          meatPos.push(
            pv, yLo, s1,  pv, yLo, s0,  pv, yHi, s0,
            pv, yLo, s1,  pv, yHi, s0,  pv, yHi, s1
          );
        } else {
          // -X face (CCW viewed from -X): (pv,yLo,s0) -> (pv,yLo,s1) -> (pv,yHi,s1) -> (pv,yHi,s0)
          meatPos.push(
            pv, yLo, s0,  pv, yLo, s1,  pv, yHi, s1,
            pv, yLo, s0,  pv, yHi, s1,  pv, yHi, s0
          );
        }
        for (let k = 0; k < 6; k++) meatNorm.push(nx, 0, 0);
      } else {
        // Normal = (0, 0, +sign)
        const nz = sign;
        if (sign > 0) {
          // +Z face (CCW viewed from +Z): (s0,yLo,pv) -> (s1,yLo,pv) -> (s1,yHi,pv) -> (s0,yHi,pv)
          meatPos.push(
            s0, yLo, pv,  s1, yLo, pv,  s1, yHi, pv,
            s0, yLo, pv,  s1, yHi, pv,  s0, yHi, pv
          );
        } else {
          // -Z face (CCW viewed from -Z): (s1,yLo,pv) -> (s0,yLo,pv) -> (s0,yHi,pv) -> (s1,yHi,pv)
          meatPos.push(
            s1, yLo, pv,  s0, yLo, pv,  s0, yHi, pv,
            s1, yLo, pv,  s0, yHi, pv,  s1, yHi, pv
          );
        }
        for (let k = 0; k < 6; k++) meatNorm.push(0, 0, nz);
      }
      meatUv.push(
        0, 0,  1, 0,  1, 1,
        0, 0,  1, 1,  0, 1
      );
    }
  }

  const slimeVerts = slimePos.length / 3;
  const meatVerts = meatPos.length / 3;
  const allPos = new Float32Array(slimePos.length + meatPos.length);
  allPos.set(slimePos, 0);
  allPos.set(meatPos, slimePos.length);
  const allNorm = new Float32Array(slimeNorm.length + meatNorm.length);
  allNorm.set(slimeNorm, 0);
  allNorm.set(meatNorm, slimeNorm.length);
  const allUv = new Float32Array(slimeUv.length + meatUv.length);
  allUv.set(slimeUv, 0);
  allUv.set(meatUv, slimeUv.length);

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(allNorm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(allUv, 2));
  out.clearGroups();
  out.addGroup(0, slimeVerts, 0);
  if (meatVerts > 0) {
    out.addGroup(slimeVerts, meatVerts, 1);
  }
  geo.dispose();
  return out;
}

/**
 * Create a seamless rounded-contour 3D ExtrudeGeometry for a connected same-color slime region.
 * Centered horizontally around the full block's bounding box (width, height), with Y from 0..height.
 * When cutEdges are supplied, sliced sides become razor-flat walls with flush UV-mapped meat texture
 * directly inside material group 1 (no protruding sticker boxes!).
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
    /** Exposed sliced edges belonging to this region */
    cutEdges?: CutEdgeMarker[];
    /** If true, emit flush UV-mapped meat cross-section quads on material group 1 */
    emitMeatFaces?: boolean;
    /** Override inward distance of the razor-flat cut plane from cell seam */
    cutPlaneInset?: number;
  }
): THREE.BufferGeometry {
  const inset = options?.inset ?? 0.035;
  const cornerRadius = options?.cornerRadius ?? 0.26;
  const bevelSize = options?.bevelSize ?? 0.045;
  const bevelThickness = options?.bevelThickness ?? 0.085;
  const bevelSegments = options?.bevelSegments ?? 4;

  const regionSet = new Set(regionCells.map((c) => cellKey(c.x, c.y)));
  const activeCuts = (options?.cutEdges ?? []).filter((ce) => regionSet.has(cellKey(ce.x, ce.y)));

  const loops = traceBoundaryLoops(regionCells, cellSize, inset + bevelSize);
  const outerLoops = loops.filter((l) => signedArea(l) > 0);
  const holeLoops = loops.filter((l) => signedArea(l) < 0);

  const mainLoop = outerLoops[0];
  if (!mainLoop) {
    return new THREE.BoxGeometry(cellSize * 0.9, height, cellSize * 0.9);
  }

  const shape = new THREE.Shape();
  buildRoundedPath(shape, mainLoop, cornerRadius, activeCuts);
  for (const h of holeLoops) {
    const holePath = new THREE.Path();
    buildRoundedPath(holePath, h, cornerRadius * 0.7, activeCuts);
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

  if (activeCuts.length > 0) {
    // Cut slightly deeper than outer bevel (inset + bevelSize) so the sliced face is 100% flat top-to-bottom!
    const cutInset = options?.cutPlaneInset ?? Math.max(inset + bevelSize + 0.008, 0.082);
    return bakeFlushCutWalls(
      geo,
      activeCuts,
      blockWidth,
      blockHeightCells,
      cellSize,
      height,
      cutInset,
      Boolean(options?.emitMeatFaces),
      inset
    );
  }

  return geo;
}
