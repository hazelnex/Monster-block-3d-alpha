import { COLOR_ORDER } from './palette';
import { cellKey, normalizeCells, splitIntoConnectedComponents } from './geometry';
import { pickColorForTheme, THEME_ORDER } from './themes';
import { BoardLayout, Cell, LevelDefinition, MonsterThemeId } from './types';

/**
 * Deterministic fast PRNG (mulberry32) so every procedural level is reproducible and testable.
 */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createBoardMask(level: number, rng: () => number): BoardLayout {
  let cols = 4;
  let rows = 4;
  if (level === 1) {
    cols = 4;
    rows = 4;
  } else if (level <= 3) {
    cols = 5;
    rows = 4;
  } else if (level <= 5) {
    cols = 5;
    rows = 5;
  } else if (level <= 8) {
    cols = 6;
    rows = 5;
  } else {
    cols = 6;
    rows = 6;
  }

  const mask: boolean[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => true)
  );

  // Add subtle playful corner notches on higher procedural levels for visual variety
  if (level >= 4 && rng() > 0.35) {
    const corner = Math.floor(rng() * 4);
    if (corner === 0) mask[0][0] = false;
    else if (corner === 1) mask[0][cols - 1] = false;
    else if (corner === 2) mask[rows - 1][0] = false;
    else mask[rows - 1][cols - 1] = false;
  }
  if (level >= 7 && rng() > 0.45) {
    const corner2 = Math.floor(rng() * 4);
    if (corner2 === 0) mask[0][cols - 1] = false;
    else if (corner2 === 1) mask[rows - 1][0] = false;
    else if (corner2 === 2) mask[rows - 1][cols - 1] = false;
    else mask[0][0] = false;
  }

  let totalCells = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (mask[r][c]) totalCells++;
    }
  }
  return { cols, rows, mask, totalCells };
}

/**
 * Partition the board mask into cute connected polyominoes (3-5 cells each).
 */
function partitionBoard(board: BoardLayout, rng: () => number): Cell[][] {
  const assigned: number[][] = Array.from({ length: board.rows }, () =>
    Array.from({ length: board.cols }, () => -1)
  );
  const regions: Cell[][] = [];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  const getUnassigned = (): Cell[] => {
    const list: Cell[] = [];
    for (let r = 0; r < board.rows; r++) {
      for (let c = 0; c < board.cols; c++) {
        if (board.mask[r][c] && assigned[r][c] === -1) list.push({ x: c, y: r });
      }
    }
    return list;
  };

  while (true) {
    const free = getUnassigned();
    if (free.length === 0) break;

    const start = free[Math.floor(rng() * free.length)];
    const targetSize = 3 + Math.floor(rng() * 3); // 3..5 cells
    const regionId = regions.length;
    const region: Cell[] = [start];
    assigned[start.y][start.x] = regionId;

    while (region.length < targetSize) {
      const frontier: Cell[] = [];
      const seen = new Set<string>();
      for (const cell of region) {
        for (const [dx, dy] of dirs) {
          const nx = cell.x + dx;
          const ny = cell.y + dy;
          if (
            nx >= 0 &&
            nx < board.cols &&
            ny >= 0 &&
            ny < board.rows &&
            board.mask[ny][nx] &&
            assigned[ny][nx] === -1
          ) {
            const k = cellKey(nx, ny);
            if (!seen.has(k)) {
              seen.add(k);
              frontier.push({ x: nx, y: ny });
            }
          }
        }
      }
      if (frontier.length === 0) break;
      const pick = frontier[Math.floor(rng() * frontier.length)];
      assigned[pick.y][pick.x] = regionId;
      region.push(pick);
    }

    regions.push(region);
  }

  // Merge tiny 1-cell orphan regions into a neighboring region so pieces feel chunky and fun
  for (let i = regions.length - 1; i >= 0; i--) {
    if (regions[i].length > 1) continue;
    const orphan = regions[i][0];
    let targetId = -1;
    for (const [dx, dy] of dirs) {
      const nx = orphan.x + dx;
      const ny = orphan.y + dy;
      if (nx >= 0 && nx < board.cols && ny >= 0 && ny < board.rows) {
        const nid = assigned[ny][nx];
        if (nid >= 0 && nid !== i && regions[nid].length > 0) {
          targetId = nid;
          break;
        }
      }
    }
    if (targetId >= 0) {
      regions[targetId].push(orphan);
      assigned[orphan.y][orphan.x] = targetId;
      regions[i] = [];
    }
  }

  return regions.filter((r) => r.length > 0);
}

/**
 * Append 1-2 extra cells adjacent to a region to create an intentionally oversized block
 * so the player gets a juicy CUT moment!
 */
function addExtraCells(region: Cell[], extraCount: number, rng: () => number): { cells: Cell[]; originalFlags: boolean[] } {
  const norm = normalizeCells(region, region.map(() => 'yellow'));
  const occupied = new Set(norm.cells.map((c) => cellKey(c.x, c.y)));
  const cells: Cell[] = norm.cells.map((c) => ({ ...c }));
  const originalFlags = cells.map(() => true);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  // Try growing neatly along one edge so the cut line is super clear and straight
  const preferAxis = rng() < 0.5 ? 'x' : 'y';
  for (let e = 0; e < extraCount; e++) {
    const candidates: Array<{ x: number; y: number; score: number }> = [];
    for (const c of cells) {
      for (const [dx, dy] of dirs) {
        const nx = c.x + dx;
        const ny = c.y + dy;
        const k = cellKey(nx, ny);
        if (!occupied.has(k)) {
          const score = preferAxis === 'x' ? Math.abs(dx) * 2 : Math.abs(dy) * 2;
          candidates.push({ x: nx, y: ny, score: score + rng() });
        }
      }
    }
    if (!candidates.length) break;
    candidates.sort((a, b) => b.score - a.score);
    const chosen = candidates[0];
    occupied.add(cellKey(chosen.x, chosen.y));
    cells.push({ x: chosen.x, y: chosen.y });
    originalFlags.push(false);
  }
  return { cells, originalFlags };
}

/**
 * Generate a deterministic, guaranteed-solvable procedural level with:
 * - Pre-placed starter blocks on Level 1 (just like the reference video!) so the board immediately feels alive and inviting
 * - Intentional oversized monster blocks that beg to be cut (blood splatter!)
 * - Intentional split mismatched-color pairs that can be stitched together into a Frankenstein "Daur Ulang" block!
 */
export function generateLevel(level: number, seedOverride?: number): LevelDefinition {
  const seed = seedOverride ?? (level * 7919 + 1337);
  const rng = createRng(seed);
  const board = createBoardMask(level, rng);
  const rawRegions = partitionBoard(board, rng);

  // Shuffle cheerful toy monster palette
  const colors = [...COLOR_ORDER];
  for (let i = colors.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [colors[i], colors[j]] = [colors[j], colors[i]];
  }

  const solution = rawRegions.map((cells, i) => ({
    cells: cells.map((c) => ({ ...c })),
    colorId: colors[i % colors.length],
  }));

  const initialBlocks: LevelDefinition['initialBlocks'] = [];
  let cutOpportunities = 0;
  let stitchOpportunities = 0;

  // Choose how many regions become oversized cut puzzles & how many become stitch puzzles
  const desiredCuts = Math.min(2, Math.max(1, Math.floor(solution.length / 2.2)));
  const desiredStitches = solution.length >= 3 ? Math.min(2, level >= 3 ? 2 : 1) : 0;

  // Pre-place 1 friendly starter block on levels 1-2 so players immediately see the goal
  const preplacedIndex = level <= 2 && solution.length >= 4 ? 0 : -1;

  for (let i = 0; i < solution.length; i++) {
    const sol = solution[i];
    const normSol = normalizeCells(
      sol.cells,
      sol.cells.map(() => sol.colorId)
    );

    if (i === preplacedIndex) {
      initialBlocks.push({
        cells: normSol.cells,
        cellColors: normSol.cellColors,
        trayIndex: -1,
        boardX: normSol.shiftX,
        boardY: normSol.shiftY,
      });
      continue;
    }

    // Check if we can split this region into two DIFFERENT-COLOR pieces => Frankenstein "Daur Ulang"!
    if (stitchOpportunities < desiredStitches && normSol.cells.length >= 3) {
      const splitParts = trySplitRegionIntoTwo(normSol.cells, rng);
      if (splitParts) {
        const altColor = colors[(i + 3) % colors.length] === sol.colorId
          ? colors[(i + 4) % colors.length]
          : colors[(i + 3) % colors.length];

        initialBlocks.push({
          cells: splitParts.partA,
          cellColors: splitParts.partA.map(() => sol.colorId),
          trayIndex: initialBlocks.length,
          hintLabel: 'Potongan A',
        });
        initialBlocks.push({
          cells: splitParts.partB,
          cellColors: splitParts.partB.map(() => altColor),
          trayIndex: initialBlocks.length,
          hintLabel: 'Potongan B',
        });
        stitchOpportunities++;
        continue;
      }
    }

    // Turn 1-2 blocks into oversized monster blocks ready to be cut!
    if (cutOpportunities < desiredCuts && normSol.cells.length >= 2) {
      const extraCount = level === 1 ? 1 : 1 + Math.floor(rng() * 2);
      const enlarged = addExtraCells(normSol.cells, extraCount, rng);
      const normEnlarged = normalizeCells(
        enlarged.cells,
        enlarged.cells.map(() => sol.colorId)
      );
      initialBlocks.push({
        cells: normEnlarged.cells,
        cellColors: normEnlarged.cellColors,
        trayIndex: initialBlocks.length,
      });
      cutOpportunities++;
      continue;
    }

    // Clean fitting block
    initialBlocks.push({
      cells: normSol.cells,
      cellColors: normSol.cellColors,
      trayIndex: initialBlocks.length,
    });
  }

  // Assign diverse, playful monster themes across blocks (with signature theme color locks!)
  const shuffledThemes: MonsterThemeId[] = [...THEME_ORDER];
  for (let i = shuffledThemes.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledThemes[i], shuffledThemes[j]] = [shuffledThemes[j], shuffledThemes[i]];
  }
  // Guarantee at least earth, strawberry, cat, or dessert show up on early levels for delight!
  if (level === 1 && initialBlocks.length >= 4) {
    shuffledThemes[0] = 'earth';
    shuffledThemes[1] = 'strawberry';
    shuffledThemes[2] = 'cat';
    shuffledThemes[3] = 'dessert';
    shuffledThemes[4] = 'ocean';
  }
  initialBlocks.forEach((b, idx) => {
    const theme = shuffledThemes[idx % shuffledThemes.length];
    const lockedColor = pickColorForTheme(theme, rng, b.cellColors[0]);
    b.theme = theme;
    b.variant = Math.floor(rng() * 3);
    if (
      theme === 'earth' ||
      theme === 'strawberry' ||
      theme === 'ocean' ||
      theme === 'stone' ||
      theme === 'smurf_cat' ||
      theme === 'banana_cat' ||
      theme === 'patrick' ||
      theme === 'shrek' ||
      theme === 'sigma_duck' ||
      theme === 'chick' ||
      theme === 'orange_cat' ||
      theme === 'pudding' ||
      theme === 'capybara' ||
      theme === 'tung_sahur'
    ) {
      b.cellColors = b.cells.map(() => lockedColor);
    }
  });

  // Shuffle tray order so it feels like a playful puzzle tabletop
  const trayOnly = initialBlocks.filter((b) => b.trayIndex >= 0);
  const placedOnly = initialBlocks.filter((b) => b.trayIndex < 0);
  for (let i = trayOnly.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [trayOnly[i], trayOnly[j]] = [trayOnly[j], trayOnly[i]];
  }
  trayOnly.forEach((b, idx) => {
    b.trayIndex = idx;
  });

  return {
    level,
    seed,
    board,
    solution,
    initialBlocks: [...placedOnly, ...trayOnly],
    cutOpportunities,
    stitchOpportunities,
  };
}

function trySplitRegionIntoTwo(
  cells: Cell[],
  rng: () => number
): { partA: Cell[]; partB: Cell[] } | null {
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const candidates: Array<{ axis: 'x' | 'y'; splitVal: number }> = [];
  for (let x = minX + 1; x <= maxX; x++) {
    candidates.push({ axis: 'x', splitVal: x });
  }
  for (let y = minY + 1; y <= maxY; y++) {
    candidates.push({ axis: 'y', splitVal: y });
  }
  if (!candidates.length) return null;

  // Shuffle split candidates
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (const cand of candidates) {
    const a: Cell[] = [];
    const b: Cell[] = [];
    for (const c of cells) {
      const v = cand.axis === 'x' ? c.x : c.y;
      if (v < cand.splitVal) a.push(c);
      else b.push(c);
    }
    if (a.length >= 1 && b.length >= 1) {
      const compA = splitIntoConnectedComponents(a, a.map(() => 'yellow'), []);
      const compB = splitIntoConnectedComponents(b, b.map(() => 'yellow'), []);
      if (compA.length === 1 && compB.length === 1) {
        return { partA: compA[0].cells, partB: compB[0].cells };
      }
    }
  }
  return null;
}

/**
 * Verify that the total cells of a level's initial tray + placed blocks are >= board.totalCells
 * (since cutting removes excess and stitching combines fragments).
 */
export function isLevelCellCountValid(def: LevelDefinition): boolean {
  let total = 0;
  for (const b of def.initialBlocks) {
    total += b.cells.length;
  }
  return total >= def.board.totalCells;
}
