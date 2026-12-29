import { getBlockBounds } from './geometry';
import { Cell, MonsterBlock } from './types';

export interface SpawnBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  step: number;
  boardOriginX: number;
  boardOriginZ: number;
  boardCols: number;
  boardRows: number;
  cellSize: number;
  binX: number;
  binZ: number;
  binClearance: number;
  margin: number;
}

/**
 * Find a strictly EMPTY non-overlapping spot on the tabletop tray for spawning a new slime block.
 * Unlimited spawning is allowed as long as a clear slot exists; returns `null` when the tabletop
 * is genuinely full so the player must delete or recycle/stitch blocks before spawning more.
 */
export function findEmptySpawnSpot(
  newCells: Cell[],
  existingBlocks: MonsterBlock[],
  bounds: SpawnBounds,
  rng: () => number = Math.random
): { x: number; z: number } | null {
  const nb = getBlockBounds(newCells);
  const halfW = (nb.width * bounds.cellSize) / 2;
  const halfH = (nb.height * bounds.cellSize) / 2;

  const boardMinX = bounds.boardOriginX - 0.55;
  const boardMaxX = bounds.boardOriginX + bounds.boardCols * bounds.cellSize + 0.55;
  const boardMinZ = bounds.boardOriginZ - 0.55;
  const boardMaxZ = bounds.boardOriginZ + bounds.boardRows * bounds.cellSize + 0.55;

  const candidates: Array<{ x: number; z: number }> = [];
  for (let gz = bounds.minZ + halfH; gz <= bounds.maxZ - halfH + 0.001; gz += bounds.step) {
    for (let gx = bounds.minX + halfW; gx <= bounds.maxX - halfW + 0.001; gx += bounds.step) {
      const overlapsBoardX = gx + halfW > boardMinX && gx - halfW < boardMaxX;
      const overlapsBoardZ = gz + halfH > boardMinZ && gz - halfH < boardMaxZ;
      if (overlapsBoardX && overlapsBoardZ) continue;

      if (Math.hypot(gx - bounds.binX, gz - bounds.binZ) < bounds.binClearance + Math.max(halfW, halfH) * 0.45) {
        continue;
      }

      candidates.push({ x: gx, z: gz });
    }
  }

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const trayBlocks = existingBlocks.filter((b) => b.boardX === null);

  for (const cand of candidates) {
    let collides = false;
    for (const other of trayBlocks) {
      const ob = getBlockBounds(other.cells);
      const ox = (ob.width * bounds.cellSize) / 2;
      const oz = (ob.height * bounds.cellSize) / 2;
      const overlapX = halfW + ox + bounds.margin - Math.abs(cand.x - other.worldX);
      const overlapZ = halfH + oz + bounds.margin - Math.abs(cand.z - other.worldY);
      if (overlapX > 0 && overlapZ > 0) {
        collides = true;
        break;
      }
    }
    if (!collides) {
      return cand;
    }
  }

  return null;
}
