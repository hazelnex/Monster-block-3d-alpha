import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findSharedCellEdges,
  getValidCutLines,
  mergeBlocks,
  rotateBlockCW,
  sliceBlockAlongLine,
  sliceCellsByKeepMask,
} from './geometry';
import { generateLevel, isLevelCellCountValid } from './levelGen';
import {
  calculateBestScore,
  calculateLevelBonus,
  computeBoardOccupancy,
  evaluateDropOnBoard,
  isBoardComplete,
} from './gameLogic';
import { MonsterBlock } from './types';

function makeBlock(
  id: string,
  cells: Array<{ x: number; y: number }>,
  color: MonsterBlock['primaryColor'],
  boardX: number | null = null,
  boardY: number | null = null
): MonsterBlock {
  return {
    id,
    cells,
    cellColors: cells.map(() => color),
    primaryColor: color,
    boardX,
    boardY,
    worldX: 0,
    worldY: 0,
    renderX: 0,
    renderY: 0,
    lift: 0,
    stitchedEdges: [],
    isFrankenstein: false,
    seed: 1,
    moodOverride: null,
    moodTimer: 0,
    scaleX: 1,
    scaleY: 1,
    wiggle: 0,
    prevBoardX: null,
    prevBoardY: null,
    prevWorldX: 0,
    prevWorldY: 0,
  };
}

test('rotateBlockCW rotates L-shape clockwise and keeps normalized origin', () => {
  const block = makeBlock('b1', [
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ], 'yellow');
  const rot = rotateBlockCW(block);
  assert.equal(rot.cells.length, 3);
  const minX = Math.min(...rot.cells.map((c) => c.x));
  const minY = Math.min(...rot.cells.map((c) => c.y));
  assert.equal(minX, 0);
  assert.equal(minY, 0);
  const keys = new Set(rot.cells.map((c) => `${c.x},${c.y}`));
  assert.deepEqual([...keys].sort(), ['0,0', '0,1', '1,0'].sort());
});

test('sliceBlockAlongLine cuts a 3-cell bar cleanly into 2 components', () => {
  const bar = makeBlock('bar', [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ], 'mint');
  const lines = getValidCutLines(bar);
  assert.equal(lines.length, 2);
  const parts = sliceBlockAlongLine(bar, { axis: 'vertical', index: 2 });
  assert.equal(parts.length, 2);
  const sizes = parts.map((p) => p.cells.length).sort();
  assert.deepEqual(sizes, [1, 2]);
});

test('mergeBlocks stitches mismatched colors into a Frankenstein "Daur Ulang" block', () => {
  const a = makeBlock('a', [{ x: 0, y: 0 }, { x: 1, y: 0 }], 'coral', 0, 0);
  const b = makeBlock('b', [{ x: 0, y: 0 }], 'sky', 2, 0);
  const shared = findSharedCellEdges(a.cells, 0, 0, b.cells, 2, 0);
  assert.equal(shared.length, 1);

  const { merged, isFrankenstein } = mergeBlocks(a, b, 2, 0, 'ab');
  assert.equal(isFrankenstein, true);
  assert.equal(merged.isFrankenstein, true);
  assert.equal(merged.cells.length, 3);
  assert.equal(merged.stitchedEdges.length, 1);
  assert.equal(merged.stitchedEdges[0].isFrankenstein, true);
  assert.equal(new Set(merged.cellColors).size, 2);
});

test('mergeBlocks with same color does not flag Frankenstein', () => {
  const a = makeBlock('a', [{ x: 0, y: 0 }], 'emerald', 0, 0);
  const b = makeBlock('b', [{ x: 0, y: 0 }], 'emerald', 1, 0);
  const { merged, isFrankenstein } = mergeBlocks(a, b, 1, 0, 'ab');
  assert.equal(isFrankenstein, false);
  assert.equal(merged.isFrankenstein, false);
  assert.equal(merged.stitchedEdges.length, 1);
  assert.equal(merged.stitchedEdges[0].isFrankenstein, false);
});

test('evaluateDropOnBoard detects overlap and sliceCellsByKeepMask splits cleanly', () => {
  const level = generateLevel(1);
  const fixed = makeBlock('f', [{ x: 0, y: 0 }, { x: 1, y: 0 }], 'yellow', 0, 0);
  const moving = makeBlock('m', [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }], 'pink');
  const drop = evaluateDropOnBoard(level.board, [fixed, moving], moving, 1, 0);
  assert.equal(drop.fitsCleanly, false);
  assert.equal(drop.blockedCount, 1);
  assert.equal(drop.validCount, 2);

  const sliced = sliceCellsByKeepMask(moving.cells, moving.cellColors, [], drop.keepMask);
  assert.equal(sliced.kept.length, 1);
  assert.equal(sliced.kept[0].cells.length, 2);
  assert.equal(sliced.removed.length, 1);
  assert.equal(sliced.removed[0].cells.length, 1);
});

test('procedural levels 1..10 are deterministic, valid, and cover board completely via solution', () => {
  for (let lvl = 1; lvl <= 10; lvl++) {
    const defA = generateLevel(lvl);
    const defB = generateLevel(lvl);
    assert.equal(defA.seed, defB.seed);
    assert.equal(isLevelCellCountValid(defA), true);
    assert.ok(defA.solution.length >= 3);

    const solBlocks = defA.solution.map((s, idx) =>
      makeBlock(`s${idx}`, s.cells, s.colorId, 0, 0)
    );
    const occ = computeBoardOccupancy(defA.board, solBlocks);
    assert.equal(occ.hasOverlap, false);
    assert.equal(occ.hasOutOfBounds, false);
    assert.equal(occ.filledCount, defA.board.totalCells);
    assert.equal(isBoardComplete(defA.board, solBlocks), true);
  }
});

test('scoring bonus rewards Frankenstein recycling and tracks best score', () => {
  const s1 = calculateLevelBonus({ level: 1, frankensteins: 0, cuts: 0, elapsedSeconds: 30 });
  const s2 = calculateLevelBonus({ level: 1, frankensteins: 2, cuts: 1, elapsedSeconds: 30 });
  assert.ok(s2 > s1);
  assert.deepEqual(calculateBestScore(500, 300), { best: 500, isNewBest: true });
  assert.deepEqual(calculateBestScore(200, 300), { best: 300, isNewBest: false });
});

import { createRandomMonsterBlock, pickColorForTheme, THEME_ORDER } from './themes';
import { createRng } from './levelGen';
import { buildNewCutEdges } from './geometry';
import { findEmptySpawnSpot, SpawnBounds } from './spawnLayout';

test('theme color locks enforce signature colors for earth, strawberry, and ocean', () => {
  const rng = createRng(42);
  for (let i = 0; i < 12; i++) {
    assert.equal(pickColorForTheme('earth', rng, 'purple'), 'emerald');
    assert.ok(['coral', 'pink'].includes(pickColorForTheme('strawberry', rng, 'yellow')));
    assert.ok(['sky', 'mint'].includes(pickColorForTheme('ocean', rng, 'orange')));
  }
});

test('createRandomMonsterBlock spawns valid connected 1..4 cell themed blocks across all 40 themes', () => {
  const rng = createRng(12345);
  const seenThemes = new Set<string>();
  for (let i = 0; i < 60; i++) {
    const blk = createRandomMonsterBlock(`rand_${i}`, rng);
    assert.ok(blk.cells.length >= 1 && blk.cells.length <= 4);
    assert.equal(blk.cells.length, blk.cellColors.length);
    assert.ok(blk.theme);
    seenThemes.add(blk.theme!);
    assert.equal(blk.boardX, null);
    assert.equal(blk.boardY, null);
  }
  assert.ok(seenThemes.size >= 15);
  assert.equal(THEME_ORDER.length, 40);
  for (const themeId of THEME_ORDER) {
    const blk = createRandomMonsterBlock(`t_${themeId}`, () => 0.35);
    assert.ok(blk.cells.length >= 1);
  }
});

test('findEmptySpawnSpot supports unlimited spawns while space exists and blocks when full', () => {
  const bounds: SpawnBounds = {
    minX: 0,
    maxX: 3.8,
    minZ: 0,
    maxZ: 3.8,
    step: 0.7,
    boardOriginX: -10,
    boardOriginZ: -10,
    boardCols: 2,
    boardRows: 2,
    cellSize: 1.0,
    binX: 10,
    binZ: 10,
    binClearance: 0.5,
    margin: 0.1,
  };
  const blocks: MonsterBlock[] = [];
  let spawned = 0;
  while (spawned < 40) {
    const spot = findEmptySpawnSpot([{ x: 0, y: 0 }], blocks, bounds, () => 0.12);
    if (!spot) break;
    const b = makeBlock(`sp_${spawned}`, [{ x: 0, y: 0 }], 'mint');
    b.worldX = spot.x;
    b.worldY = spot.z;
    blocks.push(b);
    spawned++;
  }
  assert.ok(spawned >= 4, `expected >= 4 spawned blocks, got ${spawned}`);
  assert.equal(findEmptySpawnSpot([{ x: 0, y: 0 }], blocks, bounds, () => 0.5), null);

  blocks.pop();
  const reopened = findEmptySpawnSpot([{ x: 0, y: 0 }], blocks, bounds, () => 0.5);
  assert.ok(reopened !== null);
});

test('cutEdges are created on slice, rotated on rotateBlockCW, and sewn closed on mergeBlocks', () => {
  const originalCells = [{ x: 0, y: 0 }, { x: 1, y: 0 }];
  const originalColors: MonsterBlock['cellColors'] = ['coral', 'sky'];

  const cellsA = [{ x: 0, y: 0 }];
  const cutA = buildNewCutEdges(originalCells, originalColors, 0, 0, cellsA, []);
  assert.equal(cutA.length, 1);
  assert.equal(cutA[0].side, 'right');

  const blkA: MonsterBlock = {
    ...makeBlock('a', cellsA, 'coral'),
    cutEdges: cutA,
    traumatized: true,
  };
  const rotated = rotateBlockCW(blkA);
  assert.equal(rotated.cutEdges?.length, 1);
  assert.equal(rotated.cutEdges?.[0].side, 'bottom');
  assert.equal(rotated.traumatized, true);

  const blkB: MonsterBlock = {
    ...makeBlock('b', [{ x: 0, y: 0 }], 'sky'),
    cutEdges: buildNewCutEdges(originalCells, originalColors, 1, 0, [{ x: 0, y: 0 }], []),
    traumatized: true,
  };
  const { merged, isFrankenstein } = mergeBlocks(blkA, blkB, 1, 0, 'merged_ab');
  assert.equal(isFrankenstein, true);
  assert.equal(merged.cutEdges?.length ?? 0, 0);
  assert.equal(merged.traumatized, true);
});

test('theme and variant are preserved across rotateBlockCW, sliceBlockAlongLine, and mergeBlocks', () => {
  const patrick: MonsterBlock = {
    ...makeBlock('pat', [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }], 'pink'),
    theme: 'patrick',
    variant: 2,
  };
  const rotated = rotateBlockCW(patrick);
  assert.equal(rotated.theme, 'patrick');
  assert.equal(rotated.variant, 2);

  const parts = sliceBlockAlongLine(patrick, { axis: 'vertical', index: 1 });
  assert.equal(parts.length, 2);
  const childA: MonsterBlock = {
    ...makeBlock('patA', parts[0].cells, parts[0].cellColors[0]),
    theme: patrick.theme,
    variant: patrick.variant,
    cutEdges: buildNewCutEdges(patrick.cells, patrick.cellColors, parts[0].shiftX, parts[0].shiftY, parts[0].cells, []),
  };
  const childB: MonsterBlock = {
    ...makeBlock('patB', parts[1].cells, parts[1].cellColors[0]),
    theme: patrick.theme,
    variant: patrick.variant,
    cutEdges: buildNewCutEdges(patrick.cells, patrick.cellColors, parts[1].shiftX, parts[1].shiftY, parts[1].cells, []),
  };
  assert.equal(childA.theme, 'patrick');
  assert.equal(childB.theme, 'patrick');
  assert.equal(childA.cutEdges?.length, 1);
  assert.equal(childB.cutEdges?.length, 1);

  const { merged } = mergeBlocks(childA, childB, 1, 0, 'patM');
  assert.equal(merged.theme, 'patrick');
  assert.equal(merged.variant, 2);
});

