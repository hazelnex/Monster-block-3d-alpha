import { COLOR_ORDER } from './palette';
import { cellKey, computePrimaryColor, normalizeCells } from './geometry';
import { Cell, MonsterBlock, MonsterColorId, MonsterThemeId } from './types';

export interface ThemeMeta {
  id: MonsterThemeId;
  label: string;
  /** When non-null, colors for this theme are locked to these cheerful signature tones */
  lockedColors: MonsterColorId[] | null;
  weight: number;
}

export const MONSTER_THEMES: Record<MonsterThemeId, ThemeMeta> = {
  earth: {
    id: 'earth',
    label: 'Bumi',
    lockedColors: ['emerald'],
    weight: 1.3,
  },
  strawberry: {
    id: 'strawberry',
    label: 'Stroberi',
    lockedColors: ['coral', 'pink'],
    weight: 1.35,
  },
  ocean: {
    id: 'ocean',
    label: 'Laut',
    lockedColors: ['sky', 'mint'],
    weight: 1.25,
  },
  jelly: {
    id: 'jelly',
    label: 'Jelly',
    lockedColors: null,
    weight: 1.3,
  },
  plain: {
    id: 'plain',
    label: 'Polos',
    lockedColors: null,
    weight: 1.0,
  },
  cat: {
    id: 'cat',
    label: 'Kucing',
    lockedColors: null,
    weight: 1.3,
  },
  dessert: {
    id: 'dessert',
    label: 'Manis',
    lockedColors: null,
    weight: 1.35,
  },
  dog: {
    id: 'dog',
    label: 'Anjing',
    lockedColors: null,
    weight: 1.25,
  },
  fruit: {
    id: 'fruit',
    label: 'Buah',
    lockedColors: null,
    weight: 1.2,
  },
  animal: {
    id: 'animal',
    label: 'Hewan',
    lockedColors: null,
    weight: 1.2,
  },
};

export const THEME_ORDER: MonsterThemeId[] = [
  'earth',
  'strawberry',
  'cat',
  'dessert',
  'ocean',
  'jelly',
  'dog',
  'fruit',
  'animal',
  'plain',
];

const FRUIT_COLORS: MonsterColorId[] = ['orange', 'yellow', 'lime', 'coral', 'purple', 'pink'];

/** Pick a theme using a deterministic RNG or Math.random */
export function pickRandomTheme(rng: () => number = Math.random): MonsterThemeId {
  const totalWeight = THEME_ORDER.reduce((acc, id) => acc + MONSTER_THEMES[id].weight, 0);
  let roll = rng() * totalWeight;
  for (const id of THEME_ORDER) {
    roll -= MONSTER_THEMES[id].weight;
    if (roll <= 0) return id;
  }
  return 'jelly';
}

/**
 * Pick a color obeying theme locks:
 * - earth -> emerald (Minecraft grass/dirt block)
 * - strawberry -> coral / pink
 * - ocean -> sky / mint
 * - fruit -> vibrant fruit palette
 * - others -> random color (or provided fallback if valid)
 */
export function pickColorForTheme(
  theme: MonsterThemeId,
  rng: () => number = Math.random,
  preferredColor?: MonsterColorId
): MonsterColorId {
  const meta = MONSTER_THEMES[theme];
  if (meta.lockedColors && meta.lockedColors.length > 0) {
    return meta.lockedColors[Math.floor(rng() * meta.lockedColors.length)];
  }
  if (theme === 'fruit') {
    if (preferredColor && FRUIT_COLORS.includes(preferredColor)) return preferredColor;
    return FRUIT_COLORS[Math.floor(rng() * FRUIT_COLORS.length)];
  }
  if (preferredColor) return preferredColor;
  return COLOR_ORDER[Math.floor(rng() * COLOR_ORDER.length)];
}

/**
 * Generate a cute connected random polyomino (1..4 cells) with procedural theme and color.
 */
export function generateRandomPolyomino(
  rng: () => number = Math.random,
  minCells = 1,
  maxCells = 4
): Cell[] {
  const target = minCells + Math.floor(rng() * (maxCells - minCells + 1));
  const cells: Cell[] = [{ x: 0, y: 0 }];
  const occupied = new Set<string>([cellKey(0, 0)]);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (cells.length < target) {
    const frontier: Cell[] = [];
    const seen = new Set<string>();
    for (const c of cells) {
      for (const [dx, dy] of dirs) {
        const nx = c.x + dx;
        const ny = c.y + dy;
        const k = cellKey(nx, ny);
        if (!occupied.has(k) && !seen.has(k)) {
          seen.add(k);
          frontier.push({ x: nx, y: ny });
        }
      }
    }
    if (!frontier.length) break;
    const pick = frontier[Math.floor(rng() * frontier.length)];
    occupied.add(cellKey(pick.x, pick.y));
    cells.push(pick);
  }

  return normalizeCells(cells, cells.map(() => 'yellow')).cells;
}

/**
 * Create a brand-new procedural MonsterBlock ready to spawn on the tabletop tray.
 */
export function createRandomMonsterBlock(
  id: string,
  rng: () => number = Math.random
): MonsterBlock {
  const cells = generateRandomPolyomino(rng, 1, 4);
  const theme = pickRandomTheme(rng);
  const color = pickColorForTheme(theme, rng);
  const cellColors = cells.map(() => color);
  const variant = Math.floor(rng() * 3);
  const seed = Math.floor(rng() * 9999) + 1;

  return {
    id,
    cells,
    cellColors,
    primaryColor: computePrimaryColor(cellColors),
    theme,
    variant,
    boardX: null,
    boardY: null,
    worldX: 0,
    worldY: 0,
    renderX: 0,
    renderY: 0,
    lift: 0.9,
    stitchedEdges: [],
    isFrankenstein: false,
    seed,
    moodOverride: 'celebrate',
    moodTimer: 0.85,
    scaleX: 1,
    scaleY: 1,
    wiggle: 0,
    prevBoardX: null,
    prevBoardY: null,
    prevWorldX: 0,
    prevWorldY: 0,
  };
}
