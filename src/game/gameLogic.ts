import { cellKey } from './geometry';
import { BoardLayout, MonsterBlock } from './types';

export interface BoardOccupancy {
  filledCount: number;
  totalCells: number;
  hasOverlap: boolean;
  hasOutOfBounds: boolean;
  coveredKeys: Set<string>;
}

/**
 * Inspect exact occupancy of every board-placed block.
 */
export function computeBoardOccupancy(
  board: BoardLayout,
  blocks: MonsterBlock[]
): BoardOccupancy {
  const coveredKeys = new Set<string>();
  let hasOverlap = false;
  let hasOutOfBounds = false;

  for (const b of blocks) {
    if (b.boardX === null || b.boardY === null) continue;
    for (const c of b.cells) {
      const gx = b.boardX + c.x;
      const gy = b.boardY + c.y;
      if (gx < 0 || gx >= board.cols || gy < 0 || gy >= board.rows || !board.mask[gy][gx]) {
        hasOutOfBounds = true;
        continue;
      }
      const k = cellKey(gx, gy);
      if (coveredKeys.has(k)) {
        hasOverlap = true;
      } else {
        coveredKeys.add(k);
      }
    }
  }

  return {
    filledCount: coveredKeys.size,
    totalCells: board.totalCells,
    hasOverlap,
    hasOutOfBounds,
    coveredKeys,
  };
}

/**
 * Win condition: every cavity cell on the board is filled with zero overlaps and zero overhanging cells.
 */
export function isBoardComplete(board: BoardLayout, blocks: MonsterBlock[]): boolean {
  const occ = computeBoardOccupancy(board, blocks);
  return occ.filledCount === occ.totalCells && !occ.hasOverlap && !occ.hasOutOfBounds;
}

/**
 * Compute placement mask for a block dropped at integer grid position (dropX, dropY)
 * ignoring `block.id` itself. Returns keepMask[i] = true where cell i fits cleanly into an empty valid cavity cell.
 */
export function evaluateDropOnBoard(
  board: BoardLayout,
  blocks: MonsterBlock[],
  movingBlock: MonsterBlock,
  dropX: number,
  dropY: number
): {
  keepMask: boolean[];
  validCount: number;
  blockedCount: number;
  fitsCleanly: boolean;
} {
  const occupied = new Set<string>();
  for (const b of blocks) {
    if (b.id === movingBlock.id || b.boardX === null || b.boardY === null) continue;
    for (const c of b.cells) {
      occupied.add(cellKey(b.boardX + c.x, b.boardY + c.y));
    }
  }

  const keepMask: boolean[] = [];
  let validCount = 0;
  let blockedCount = 0;
  for (const c of movingBlock.cells) {
    const gx = dropX + c.x;
    const gy = dropY + c.y;
    const inBounds =
      gx >= 0 && gx < board.cols && gy >= 0 && gy < board.rows && board.mask[gy][gx];
    const free = inBounds && !occupied.has(cellKey(gx, gy));
    keepMask.push(free);
    if (free) validCount++;
    else blockedCount++;
  }

  return {
    keepMask,
    validCount,
    blockedCount,
    fitsCleanly: blockedCount === 0 && validCount === movingBlock.cells.length,
  };
}

/**
 * Scoring formula rewarding clean snaps, bold cuts, and Frankenstein "Daur Ulang" stitching!
 */
export function calculateLevelBonus(params: {
  level: number;
  frankensteins: number;
  cuts: number;
  elapsedSeconds: number;
}): number {
  const base = 150 + params.level * 50;
  const recycleBonus = params.frankensteins * 120;
  const cutBonus = params.cuts * 40;
  const speedBonus = Math.max(0, Math.round(120 - params.elapsedSeconds * 1.2));
  return base + recycleBonus + cutBonus + speedBonus;
}

export function calculateBestScore(current: number, prevBest: number): { best: number; isNewBest: boolean } {
  if (current > prevBest) {
    return { best: current, isNewBest: true };
  }
  return { best: prevBest, isNewBest: false };
}
