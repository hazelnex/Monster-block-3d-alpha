import { COLOR_ORDER } from './palette';
import { cellKey, computePrimaryColor, normalizeCells } from './geometry';
import { Cell, MonsterBlock, MonsterColorId, MonsterThemeId } from './types';

export interface ThemeMeta {
  id: MonsterThemeId;
  label: string;
  /** When non-null, colors for this theme are locked to these signature tones */
  lockedColors: MonsterColorId[] | null;
  /** Optional custom 3D body surface tint overriding the default slime palette color */
  bodyColorHex?: string;
  bodyDarkHex?: string;
  /** Matte food/stone feel instead of ultra-glossy clearcoat */
  matte?: boolean;
  weight: number;
}

export const MONSTER_THEMES: Record<MonsterThemeId, ThemeMeta> = {
  // Original 10
  earth: { id: 'earth', label: 'Bumi', lockedColors: ['emerald'], weight: 1.2 },
  strawberry: { id: 'strawberry', label: 'Stroberi', lockedColors: ['coral', 'pink'], weight: 1.25 },
  ocean: { id: 'ocean', label: 'Laut', lockedColors: ['sky', 'mint'], weight: 1.15 },
  jelly: { id: 'jelly', label: 'Jelly', lockedColors: null, weight: 1.15 },
  plain: { id: 'plain', label: 'Polos', lockedColors: null, weight: 0.9 },
  cat: { id: 'cat', label: 'Kucing', lockedColors: null, weight: 1.1 },
  dessert: { id: 'dessert', label: 'Manis', lockedColors: null, weight: 1.15 },
  dog: { id: 'dog', label: 'Anjing', lockedColors: null, weight: 1.05 },
  fruit: { id: 'fruit', label: 'Buah', lockedColors: null, weight: 1.0 },
  animal: { id: 'animal', label: 'Hewan', lockedColors: null, weight: 1.0 },

  // 15 Meme & Pop Culture
  stone: { id: 'stone', label: 'Batu 🗿', lockedColors: ['sky'], bodyColorHex: '#9aa3ad', bodyDarkHex: '#5e6772', matte: true, weight: 1.2 },
  tung_sahur: { id: 'tung_sahur', label: 'Tung Sahur', lockedColors: ['orange'], bodyColorHex: '#b87642', bodyDarkHex: '#73441f', matte: true, weight: 1.2 },
  cat_head: { id: 'cat_head', label: 'Kepala Kucing', lockedColors: ['pink', 'yellow', 'orange'], weight: 1.05 },
  baby_head: { id: 'baby_head', label: 'Kepala Bayi', lockedColors: ['coral', 'pink'], bodyColorHex: '#ffd7ba', bodyDarkHex: '#d99e7d', weight: 1.05 },
  smurf_cat: { id: 'smurf_cat', label: 'Smurf Cat', lockedColors: ['sky'], bodyColorHex: '#4ea7f5', bodyDarkHex: '#2567a8', weight: 1.15 },
  banana_cat: { id: 'banana_cat', label: 'Banana Cat', lockedColors: ['yellow'], bodyColorHex: '#ffe047', bodyDarkHex: '#c9a114', weight: 1.15 },
  sigma_head: { id: 'sigma_head', label: 'Kepala Sigma', lockedColors: ['sky', 'purple'], bodyColorHex: '#7d8fa3', bodyDarkHex: '#485566', matte: true, weight: 1.1 },
  ceo_monkey: { id: 'ceo_monkey', label: 'Monyet CEO', lockedColors: ['orange'], bodyColorHex: '#9b643b', bodyDarkHex: '#5e381c', matte: true, weight: 1.1 },
  capybara: { id: 'capybara', label: 'Capybara', lockedColors: ['orange'], bodyColorHex: '#b58458', bodyDarkHex: '#7a5230', matte: true, weight: 1.2 },
  fried_fish: { id: 'fried_fish', label: 'Ikan Goreng', lockedColors: ['orange'], bodyColorHex: '#d99038', bodyDarkHex: '#8a4f12', matte: true, weight: 1.05 },
  ayam_geprek: { id: 'ayam_geprek', label: 'Ayam Geprek', lockedColors: ['coral'], bodyColorHex: '#c96f32', bodyDarkHex: '#823b10', matte: true, weight: 1.1 },
  patrick: { id: 'patrick', label: 'Patrick Star', lockedColors: ['pink'], bodyColorHex: '#ff8da6', bodyDarkHex: '#c4516e', weight: 1.2 },
  shrek: { id: 'shrek', label: 'Kepala Shrek', lockedColors: ['lime'], bodyColorHex: '#89ba3b', bodyDarkHex: '#52781a', weight: 1.15 },
  among_us: { id: 'among_us', label: 'Among Us', lockedColors: ['coral', 'sky', 'lime', 'pink', 'purple', 'orange'], weight: 1.2 },
  sigma_duck: { id: 'sigma_duck', label: 'Bebek Sigma', lockedColors: ['yellow'], bodyColorHex: '#ffdf4d', bodyDarkHex: '#c79b18', weight: 1.15 },

  // 6 Cute Animals
  kitty_bow: { id: 'kitty_bow', label: 'Kucing Pita', lockedColors: ['pink'], bodyColorHex: '#fff5f7', bodyDarkHex: '#e3bfc8', weight: 1.2 },
  sun_bear: { id: 'sun_bear', label: 'Beruang Madu', lockedColors: ['orange'], bodyColorHex: '#4f3a31', bodyDarkHex: '#2b1e18', matte: true, weight: 1.05 },
  white_bunny: { id: 'white_bunny', label: 'Kelinci Putih', lockedColors: ['pink'], bodyColorHex: '#faf7f2', bodyDarkHex: '#d4ccc2', weight: 1.15 },
  hamster: { id: 'hamster', label: 'Hamster', lockedColors: ['orange'], bodyColorHex: '#f2c185', bodyDarkHex: '#bf8545', weight: 1.1 },
  chick: { id: 'chick', label: 'Anak Ayam', lockedColors: ['yellow'], bodyColorHex: '#ffe96b', bodyDarkHex: '#d1ae28', weight: 1.15 },
  orange_cat: { id: 'orange_cat', label: 'Kucing Oren', lockedColors: ['orange'], bodyColorHex: '#ff9c42', bodyDarkHex: '#c96518', weight: 1.15 },

  // 9 Sweet Foods & Drinks
  pudding: { id: 'pudding', label: 'Pudding', lockedColors: ['yellow'], bodyColorHex: '#ffe38a', bodyDarkHex: '#cc9d2c', weight: 1.2 },
  mochi: { id: 'mochi', label: 'Mochi', lockedColors: ['pink', 'mint', 'purple', 'yellow'], matte: true, weight: 1.15 },
  strawberry_milk: { id: 'strawberry_milk', label: 'Susu Stroberi', lockedColors: ['pink'], bodyColorHex: '#ffc2d4', bodyDarkHex: '#e085a3', weight: 1.15 },
  peach: { id: 'peach', label: 'Peach', lockedColors: ['coral'], bodyColorHex: '#ffb399', bodyDarkHex: '#de7859', weight: 1.1 },
  bubble_tea: { id: 'bubble_tea', label: 'Bubble Tea', lockedColors: ['orange'], bodyColorHex: '#deb892', bodyDarkHex: '#a3784f', weight: 1.2 },
  marshmallow: { id: 'marshmallow', label: 'Marshmallow', lockedColors: ['pink'], bodyColorHex: '#fff9f5', bodyDarkHex: '#ddd0c8', matte: true, weight: 1.1 },
  pink_donut: { id: 'pink_donut', label: 'Donat Pink', lockedColors: ['pink'], bodyColorHex: '#ff8fb8', bodyDarkHex: '#cc4d7d', weight: 1.15 },
  cupcake: { id: 'cupcake', label: 'Cupcake', lockedColors: ['pink', 'purple', 'sky', 'yellow'], weight: 1.15 },
  macaron: { id: 'macaron', label: 'Macaron', lockedColors: ['mint', 'pink', 'purple', 'yellow', 'sky'], matte: true, weight: 1.15 },
};

export const THEME_ORDER: MonsterThemeId[] = [
  'earth', 'strawberry', 'ocean', 'jelly', 'plain', 'cat', 'dessert', 'dog', 'fruit', 'animal',
  'stone', 'tung_sahur', 'cat_head', 'baby_head', 'smurf_cat', 'banana_cat', 'sigma_head', 'ceo_monkey',
  'capybara', 'fried_fish', 'ayam_geprek', 'patrick', 'shrek', 'among_us', 'sigma_duck',
  'kitty_bow', 'sun_bear', 'white_bunny', 'hamster', 'chick', 'orange_cat',
  'pudding', 'mochi', 'strawberry_milk', 'peach', 'bubble_tea', 'marshmallow', 'pink_donut', 'cupcake', 'macaron',
];

const FRUIT_COLORS: MonsterColorId[] = ['orange', 'yellow', 'lime', 'coral', 'purple', 'pink'];

export function pickRandomTheme(rng: () => number = Math.random): MonsterThemeId {
  const totalWeight = THEME_ORDER.reduce((acc, id) => acc + MONSTER_THEMES[id].weight, 0);
  let roll = rng() * totalWeight;
  for (const id of THEME_ORDER) {
    roll -= MONSTER_THEMES[id].weight;
    if (roll <= 0) return id;
  }
  return 'jelly';
}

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
    cutEdges: [],
    traumatized: false,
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
