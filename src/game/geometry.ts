import { Cell, CutEdgeMarker, CutLine, CutSide, MonsterBlock, MonsterColorId, StitchedEdge } from './types';

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function getBlockBounds(cells: Cell[]): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of cells) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
  }
  if (!cells.length) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

export function computePrimaryColor(cellColors: MonsterColorId[]): MonsterColorId {
  const counts = new Map<MonsterColorId, number>();
  let best: MonsterColorId = cellColors[0] ?? 'yellow';
  let bestCount = 0;
  for (const col of cellColors) {
    const next = (counts.get(col) ?? 0) + 1;
    counts.set(col, next);
    if (next > bestCount) {
      bestCount = next;
      best = col;
    }
  }
  return best;
}

export function isMultiColor(cellColors: MonsterColorId[]): boolean {
  if (cellColors.length <= 1) return false;
  const first = cellColors[0];
  for (let i = 1; i < cellColors.length; i++) {
    if (cellColors[i] !== first) return true;
  }
  return false;
}

export function normalizeCells(
  cells: Cell[],
  cellColors: MonsterColorId[],
  stitchedEdges: StitchedEdge[] = []
): {
  cells: Cell[];
  cellColors: MonsterColorId[];
  stitchedEdges: StitchedEdge[];
  shiftX: number;
  shiftY: number;
} {
  const { minX, minY } = getBlockBounds(cells);
  const normCells = cells.map((c) => ({ x: c.x - minX, y: c.y - minY }));
  const present = new Set(normCells.map((c) => cellKey(c.x, c.y)));
  const normEdges = stitchedEdges
    .map((e) => ({
      ...e,
      ax: e.ax - minX,
      ay: e.ay - minY,
      bx: e.bx - minX,
      by: e.by - minY,
    }))
    .filter((e) => present.has(cellKey(e.ax, e.ay)) && present.has(cellKey(e.bx, e.by)));
  return {
    cells: normCells,
    cellColors: [...cellColors],
    stitchedEdges: normEdges,
    shiftX: minX,
    shiftY: minY,
  };
}

export function rotateSideCW(side: CutSide): CutSide {
  if (side === 'top') return 'right';
  if (side === 'right') return 'bottom';
  if (side === 'bottom') return 'left';
  return 'top';
}

export function transformCutEdges(
  cutEdges: CutEdgeMarker[] | undefined,
  keptCells: Cell[],
  shiftX: number,
  shiftY: number
): CutEdgeMarker[] {
  if (!cutEdges || cutEdges.length === 0) return [];
  const present = new Set(keptCells.map((c) => cellKey(c.x, c.y)));
  return cutEdges
    .map((e) => ({ ...e, x: e.x - shiftX, y: e.y - shiftY }))
    .filter((e) => present.has(cellKey(e.x, e.y)));
}

export function buildNewCutEdges(
  originalCells: Cell[],
  originalColors: MonsterColorId[],
  partShiftX: number,
  partShiftY: number,
  partCells: Cell[],
  existingCutEdges: CutEdgeMarker[] | undefined
): CutEdgeMarker[] {
  const origSet = new Set(originalCells.map((c) => cellKey(c.x, c.y)));
  const partSet = new Set(partCells.map((c) => cellKey(c.x, c.y)));
  const colorMap = new Map<string, MonsterColorId>();
  originalCells.forEach((c, i) => colorMap.set(cellKey(c.x, c.y), originalColors[i]));

  const out = transformCutEdges(existingCutEdges, partCells, partShiftX, partShiftY);
  const existingKeys = new Set(out.map((e) => `${e.x},${e.y},${e.side}`));

  const dirs: Array<{ dx: number; dy: number; side: CutSide }> = [
    { dx: 1, dy: 0, side: 'right' },
    { dx: -1, dy: 0, side: 'left' },
    { dx: 0, dy: 1, side: 'bottom' },
    { dx: 0, dy: -1, side: 'top' },
  ];

  for (const c of partCells) {
    const ox = c.x + partShiftX;
    const oy = c.y + partShiftY;
    const bloodColor = colorMap.get(cellKey(ox, oy));
    for (const d of dirs) {
      const nbPartKey = cellKey(c.x + d.dx, c.y + d.dy);
      const nbOrigKey = cellKey(ox + d.dx, oy + d.dy);
      if (!partSet.has(nbPartKey) && origSet.has(nbOrigKey)) {
        const k = `${c.x},${c.y},${d.side}`;
        if (!existingKeys.has(k)) {
          existingKeys.add(k);
          out.push({ x: c.x, y: c.y, side: d.side, bloodColor });
        }
      }
    }
  }
  return out;
}

/**
 * Rotate a block 90 degrees clockwise around its bounding box.
 */
export function rotateBlockCW(block: MonsterBlock): MonsterBlock {
  const { height } = getBlockBounds(block.cells);
  const rotCells = block.cells.map((c) => ({
    x: height - 1 - c.y,
    y: c.x,
  }));
  const rotEdges = block.stitchedEdges.map((e) => ({
    ...e,
    ax: height - 1 - e.ay,
    ay: e.ax,
    bx: height - 1 - e.by,
    by: e.bx,
  }));
  const rotCutEdges: CutEdgeMarker[] = (block.cutEdges ?? []).map((e) => ({
    ...e,
    x: height - 1 - e.y,
    y: e.x,
    side: rotateSideCW(e.side),
  }));
  const norm = normalizeCells(rotCells, block.cellColors, rotEdges);
  const normCutEdges = transformCutEdges(rotCutEdges, norm.cells, norm.shiftX, norm.shiftY);
  return {
    ...block,
    cells: norm.cells,
    cellColors: norm.cellColors,
    stitchedEdges: norm.stitchedEdges,
    cutEdges: normCutEdges,
    traumatized: block.traumatized ?? false,
    primaryColor: computePrimaryColor(norm.cellColors),
    theme: block.theme,
    variant: block.variant,
    isFrankenstein: isMultiColor(norm.cellColors),
  };
}

/**
 * Partition an arbitrary list of cells + colors into 4-connected components.
 */
export function splitIntoConnectedComponents(
  cells: Cell[],
  cellColors: MonsterColorId[],
  stitchedEdges: StitchedEdge[]
): Array<{ cells: Cell[]; cellColors: MonsterColorId[]; stitchedEdges: StitchedEdge[]; shiftX: number; shiftY: number }> {
  const idxMap = new Map<string, number>();
  cells.forEach((c, i) => idxMap.set(cellKey(c.x, c.y), i));
  const visited = new Uint8Array(cells.length);
  const groups: Array<{ cells: Cell[]; cellColors: MonsterColorId[]; stitchedEdges: StitchedEdge[]; shiftX: number; shiftY: number }> = [];

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (let i = 0; i < cells.length; i++) {
    if (visited[i]) continue;
    const queue = [i];
    visited[i] = 1;
    const compIndices: number[] = [];
    while (queue.length) {
      const cur = queue.pop()!;
      compIndices.push(cur);
      const cell = cells[cur];
      for (const [dx, dy] of dirs) {
        const nbIdx = idxMap.get(cellKey(cell.x + dx, cell.y + dy));
        if (nbIdx !== undefined && !visited[nbIdx]) {
          visited[nbIdx] = 1;
          queue.push(nbIdx);
        }
      }
    }
    const compCells = compIndices.map((idx) => cells[idx]);
    const compColors = compIndices.map((idx) => cellColors[idx]);
    const norm = normalizeCells(compCells, compColors, stitchedEdges);
    groups.push(norm);
  }
  return groups;
}

/**
 * Cut a block along a straight vertical or horizontal line in local coordinates.
 * Returns the resulting 4-connected components (at least 2 if cut splits the block).
 */
export function sliceBlockAlongLine(
  block: MonsterBlock,
  line: CutLine
): Array<{ cells: Cell[]; cellColors: MonsterColorId[]; stitchedEdges: StitchedEdge[]; shiftX: number; shiftY: number; side: 'a' | 'b' }> {
  const sideACells: Cell[] = [];
  const sideAColors: MonsterColorId[] = [];
  const sideBCells: Cell[] = [];
  const sideBColors: MonsterColorId[] = [];

  for (let i = 0; i < block.cells.length; i++) {
    const c = block.cells[i];
    const col = block.cellColors[i];
    const val = line.axis === 'vertical' ? c.x : c.y;
    if (val < line.index) {
      sideACells.push(c);
      sideAColors.push(col);
    } else {
      sideBCells.push(c);
      sideBColors.push(col);
    }
  }

  if (sideACells.length === 0 || sideBCells.length === 0) {
    return [];
  }

  const compsA = splitIntoConnectedComponents(sideACells, sideAColors, block.stitchedEdges).map((g) => ({
    ...g,
    side: 'a' as const,
  }));
  const compsB = splitIntoConnectedComponents(sideBCells, sideBColors, block.stitchedEdges).map((g) => ({
    ...g,
    side: 'b' as const,
  }));
  return [...compsA, ...compsB];
}

/**
 * Apply multiple cut lines (used when a block is dropped overlapping multiple cells/borders).
 * Keeps track of which resulting cells fit cleanly on the board vs overflow/collide.
 */
export function sliceCellsByKeepMask(
  cells: Cell[],
  cellColors: MonsterColorId[],
  stitchedEdges: StitchedEdge[],
  keepMask: boolean[]
): {
  kept: Array<{ cells: Cell[]; cellColors: MonsterColorId[]; stitchedEdges: StitchedEdge[]; shiftX: number; shiftY: number }>;
  removed: Array<{ cells: Cell[]; cellColors: MonsterColorId[]; stitchedEdges: StitchedEdge[]; shiftX: number; shiftY: number }>;
} {
  const keepCells: Cell[] = [];
  const keepColors: MonsterColorId[] = [];
  const remCells: Cell[] = [];
  const remColors: MonsterColorId[] = [];

  for (let i = 0; i < cells.length; i++) {
    if (keepMask[i]) {
      keepCells.push(cells[i]);
      keepColors.push(cellColors[i]);
    } else {
      remCells.push(cells[i]);
      remColors.push(cellColors[i]);
    }
  }

  return {
    kept: keepCells.length ? splitIntoConnectedComponents(keepCells, keepColors, stitchedEdges) : [],
    removed: remCells.length ? splitIntoConnectedComponents(remCells, remColors, stitchedEdges) : [],
  };
}

/**
 * Determine clean straight cut lines that separate kept cells from removed cells (for visual dotted lines + scissor placement).
 */
export function computeCutBoundaryEdges(
  cells: Cell[],
  keepMask: boolean[]
): Array<{ axis: 'vertical' | 'horizontal'; x: number; y: number }> {
  const keepSet = new Set<string>();
  const remSet = new Set<string>();
  for (let i = 0; i < cells.length; i++) {
    const k = cellKey(cells[i].x, cells[i].y);
    if (keepMask[i]) keepSet.add(k);
    else remSet.add(k);
  }
  const edges: Array<{ axis: 'vertical' | 'horizontal'; x: number; y: number }> = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (!keepMask[i]) continue;
    if (remSet.has(cellKey(c.x + 1, c.y))) {
      edges.push({ axis: 'vertical', x: c.x + 1, y: c.y });
    }
    if (remSet.has(cellKey(c.x - 1, c.y))) {
      edges.push({ axis: 'vertical', x: c.x, y: c.y });
    }
    if (remSet.has(cellKey(c.x, c.y + 1))) {
      edges.push({ axis: 'horizontal', x: c.x, y: c.y + 1 });
    }
    if (remSet.has(cellKey(c.x, c.y - 1))) {
      edges.push({ axis: 'horizontal', x: c.x, y: c.y });
    }
  }
  return edges;
}

/**
 * Find the best primary cut line for animating scissors across a block cut.
 */
export function findBestCutLineForMask(cells: Cell[], keepMask: boolean[]): CutLine | null {
  const edges = computeCutBoundaryEdges(cells, keepMask);
  if (edges.length === 0) return null;

  const vCounts = new Map<number, number>();
  const hCounts = new Map<number, number>();
  for (const e of edges) {
    if (e.axis === 'vertical') {
      vCounts.set(e.x, (vCounts.get(e.x) ?? 0) + 1);
    } else {
      hCounts.set(e.y, (hCounts.get(e.y) ?? 0) + 1);
    }
  }

  let best: CutLine | null = null;
  let bestCount = 0;
  for (const [x, count] of vCounts) {
    if (count > bestCount) {
      bestCount = count;
      best = { axis: 'vertical', index: x };
    }
  }
  for (const [y, count] of hCounts) {
    if (count > bestCount) {
      bestCount = count;
      best = { axis: 'horizontal', index: y };
    }
  }
  return best;
}

/**
 * Check if a block placed at (blockAX, blockAY) and another at (blockBX, blockBY)
 * share touching cell edges (in integer grid coordinates) without overlapping.
 */
export function findSharedCellEdges(
  cellsA: Cell[],
  ax: number,
  ay: number,
  cellsB: Cell[],
  bx: number,
  by: number
): Array<{ ax: number; ay: number; bx: number; by: number; gx1: number; gy1: number; gx2: number; gy2: number }> {
  const setA = new Map<string, Cell>();
  for (const c of cellsA) {
    setA.set(cellKey(ax + c.x, ay + c.y), c);
  }
  const shared: Array<{ ax: number; ay: number; bx: number; by: number; gx1: number; gy1: number; gx2: number; gy2: number }> = [];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const cB of cellsB) {
    const gxB = bx + cB.x;
    const gyB = by + cB.y;
    if (setA.has(cellKey(gxB, gyB))) {
      // Overlapping! Cannot stitch overlapping blocks.
      return [];
    }
    for (const [dx, dy] of dirs) {
      const gxA = gxB + dx;
      const gyA = gyB + dy;
      const cA = setA.get(cellKey(gxA, gyA));
      if (cA) {
        // Store grid coordinates for the shared edge segment
        if (dx === 1) {
          // A is right of B
          shared.push({ ax: cA.x, ay: cA.y, bx: cB.x, by: cB.y, gx1: gxA, gy1: gyA, gx2: gxA, gy2: gyA + 1 });
        } else if (dx === -1) {
          // A is left of B
          shared.push({ ax: cA.x, ay: cA.y, bx: cB.x, by: cB.y, gx1: gxB, gy1: gyB, gx2: gxB, gy2: gyB + 1 });
        } else if (dy === 1) {
          // A is below B
          shared.push({ ax: cA.x, ay: cA.y, bx: cB.x, by: cB.y, gx1: gxA, gy1: gyA, gx2: gxA + 1, gy2: gyA });
        } else {
          // A is above B
          shared.push({ ax: cA.x, ay: cA.y, bx: cB.x, by: cB.y, gx1: gxB, gy1: gyB, gx2: gxB + 1, gy2: gyB });
        }
      }
    }
  }
  return shared;
}

/**
 * Merge two blocks A and B into ONE unified MonsterBlock!
 * Preserves every cell's exact color so mismatched colors become a
 * patchwork Frankenstein "Daur Ulang" block with visible zigzag stitches.
 */
export function mergeBlocks(
  blockA: MonsterBlock,
  blockB: MonsterBlock,
  /** Integer cell offset of B relative to A's origin (0,0) */
  offsetBX: number,
  offsetBY: number,
  newId: string
): { merged: MonsterBlock; isFrankenstein: boolean } {
  const combinedCells: Cell[] = [];
  const combinedColors: MonsterColorId[] = [];
  const mapA = new Map<string, MonsterColorId>();
  const mapB = new Map<string, MonsterColorId>();

  for (let i = 0; i < blockA.cells.length; i++) {
    const c = blockA.cells[i];
    combinedCells.push({ x: c.x, y: c.y });
    combinedColors.push(blockA.cellColors[i]);
    mapA.set(cellKey(c.x, c.y), blockA.cellColors[i]);
  }

  for (let i = 0; i < blockB.cells.length; i++) {
    const c = { x: blockB.cells[i].x + offsetBX, y: blockB.cells[i].y + offsetBY };
    combinedCells.push(c);
    combinedColors.push(blockB.cellColors[i]);
    mapB.set(cellKey(c.x, c.y), blockB.cellColors[i]);
  }

  // Carry over existing stitches from both A and B
  const stitches: StitchedEdge[] = [
    ...blockA.stitchedEdges.map((e) => ({ ...e })),
    ...blockB.stitchedEdges.map((e) => ({
      ...e,
      ax: e.ax + offsetBX,
      ay: e.ay + offsetBY,
      bx: e.bx + offsetBX,
      by: e.by + offsetBY,
    })),
  ];

  // Add new seam stitches across every shared edge between A and B
  let newlyMismatched = false;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [keyB, colB] of mapB) {
    const [bxStr, byStr] = keyB.split(',');
    const bx = Number(bxStr);
    const by = Number(byStr);
    for (const [dx, dy] of dirs) {
      const colA = mapA.get(cellKey(bx + dx, by + dy));
      if (colA !== undefined) {
        const mismatch = colA !== colB;
        if (mismatch) newlyMismatched = true;
        stitches.push({
          ax: bx + dx,
          ay: by + dy,
          bx,
          by,
          isFrankenstein: mismatch,
        });
      }
    }
  }

  const norm = normalizeCells(combinedCells, combinedColors, stitches);
  const frankenstein = isMultiColor(norm.cellColors);

  // Combine cut wound edges from both blocks, stripping any wound face that just got sewn closed!
  const combinedCellSet = new Set(combinedCells.map((c) => cellKey(c.x, c.y)));
  const rawCutEdges: CutEdgeMarker[] = [
    ...(blockA.cutEdges ?? []),
    ...(blockB.cutEdges ?? []).map((e) => ({ ...e, x: e.x + offsetBX, y: e.y + offsetBY })),
  ].filter((e) => {
    const dx = e.side === 'right' ? 1 : e.side === 'left' ? -1 : 0;
    const dy = e.side === 'bottom' ? 1 : e.side === 'top' ? -1 : 0;
    return !combinedCellSet.has(cellKey(e.x + dx, e.y + dy));
  });
  const normCutEdges = transformCutEdges(rawCutEdges, norm.cells, norm.shiftX, norm.shiftY);
  const stillTraumatized = Boolean(blockA.traumatized || blockB.traumatized);

  const merged: MonsterBlock = {
    id: newId,
    cells: norm.cells,
    cellColors: norm.cellColors,
    primaryColor: computePrimaryColor(norm.cellColors),
    theme: blockA.theme ?? blockB.theme,
    variant: blockA.variant ?? blockB.variant,
    boardX: blockA.boardX !== null ? blockA.boardX + norm.shiftX : null,
    boardY: blockA.boardY !== null ? blockA.boardY + norm.shiftY : null,
    worldX: blockA.worldX,
    worldY: blockA.worldY,
    renderX: blockA.renderX,
    renderY: blockA.renderY,
    lift: 0,
    stitchedEdges: norm.stitchedEdges,
    cutEdges: normCutEdges,
    traumatized: stillTraumatized,
    isFrankenstein: frankenstein,
    seed: (blockA.seed + blockB.seed) % 9973,
    moodOverride: stillTraumatized ? 'sad' : frankenstein ? 'frankenstein' : 'happy',
    moodTimer: stillTraumatized ? 0 : newlyMismatched ? 2.8 : 1.4,
    scaleX: 1.18,
    scaleY: 0.84,
    wiggle: 0.7,
    prevBoardX: null,
    prevBoardY: null,
    prevWorldX: blockA.worldX,
    prevWorldY: blockA.worldY,
  };

  return { merged, isFrankenstein: frankenstein && (newlyMismatched || !blockA.isFrankenstein || !blockB.isFrankenstein) };
}

/**
 * Determine which outer edges a cell has (top/right/bottom/left) for clean rounded silhouette rendering.
 */
export function getCellNeighbors(cells: Cell[]): Map<string, { top: boolean; right: boolean; bottom: boolean; left: boolean }> {
  const set = new Set(cells.map((c) => cellKey(c.x, c.y)));
  const out = new Map<string, { top: boolean; right: boolean; bottom: boolean; left: boolean }>();
  for (const c of cells) {
    out.set(cellKey(c.x, c.y), {
      top: set.has(cellKey(c.x, c.y - 1)),
      right: set.has(cellKey(c.x + 1, c.y)),
      bottom: set.has(cellKey(c.x, c.y + 1)),
      left: set.has(cellKey(c.x - 1, c.y)),
    });
  }
  return out;
}

/**
 * Pick the nicest interior cell center for placing a monster's cute eyes/mouth.
 */
export function findFaceAnchor(cells: Cell[]): { x: number; y: number; wide: boolean } {
  const set = new Set(cells.map((c) => cellKey(c.x, c.y)));
  let bestPair: { x: number; y: number } | null = null;
  // Prefer a horizontal pair near the center so eyes sit comfortably wide
  const { width, height } = getBlockBounds(cells);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  let bestPairDist = Infinity;

  for (const c of cells) {
    if (set.has(cellKey(c.x + 1, c.y))) {
      const mx = c.x + 0.5;
      const my = c.y;
      const d = Math.hypot(mx - cx, my - cy);
      if (d < bestPairDist) {
        bestPairDist = d;
        bestPair = { x: mx, y: my };
      }
    }
  }
  if (bestPair) {
    return { x: bestPair.x, y: bestPair.y, wide: true };
  }
  // Otherwise pick single cell closest to centroid
  let bestCell = cells[0] ?? { x: 0, y: 0 };
  let bestDist = Infinity;
  for (const c of cells) {
    const d = Math.hypot(c.x - cx, c.y - cy);
    if (d < bestDist) {
      bestDist = d;
      bestCell = c;
    }
  }
  return { x: bestCell.x, y: bestCell.y, wide: false };
}

/**
 * Return list of valid single-line cut indices on a block for manual Gunting mode.
 */
export function getValidCutLines(block: MonsterBlock): CutLine[] {
  const { width, height } = getBlockBounds(block.cells);
  const lines: CutLine[] = [];
  for (let x = 1; x < width; x++) {
    if (sliceBlockAlongLine(block, { axis: 'vertical', index: x }).length >= 2) {
      lines.push({ axis: 'vertical', index: x });
    }
  }
  for (let y = 1; y < height; y++) {
    if (sliceBlockAlongLine(block, { axis: 'horizontal', index: y }).length >= 2) {
      lines.push({ axis: 'horizontal', index: y });
    }
  }
  return lines;
}
