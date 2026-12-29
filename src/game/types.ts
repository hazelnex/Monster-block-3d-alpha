export type GamePhase = 'title' | 'playing' | 'paused' | 'victory';

export type ToolMode = 'move' | 'cut' | 'stitch';

export type MonsterColorId =
  | 'yellow'
  | 'coral'
  | 'sky'
  | 'mint'
  | 'emerald'
  | 'orange'
  | 'purple'
  | 'pink'
  | 'lime';

export type MonsterThemeId =
  // Original 10
  | 'plain'
  | 'jelly'
  | 'earth'
  | 'strawberry'
  | 'ocean'
  | 'cat'
  | 'dessert'
  | 'dog'
  | 'fruit'
  | 'animal'
  // 15 Meme & Pop Culture
  | 'stone'
  | 'tung_sahur'
  | 'cat_head'
  | 'baby_head'
  | 'smurf_cat'
  | 'banana_cat'
  | 'sigma_head'
  | 'ceo_monkey'
  | 'capybara'
  | 'fried_fish'
  | 'ayam_geprek'
  | 'patrick'
  | 'shrek'
  | 'among_us'
  | 'sigma_duck'
  // 6 Cute Animals
  | 'kitty_bow'
  | 'sun_bear'
  | 'white_bunny'
  | 'hamster'
  | 'chick'
  | 'orange_cat'
  // 9 Sweet Foods & Drinks
  | 'pudding'
  | 'mochi'
  | 'strawberry_milk'
  | 'peach'
  | 'bubble_tea'
  | 'marshmallow'
  | 'pink_donut'
  | 'cupcake'
  | 'macaron';

export type CutToolId = 'scissors' | 'knife';
export type CutTechnique = 'snip' | 'slice' | 'chop';

export type CutSide = 'top' | 'right' | 'bottom' | 'left';

export interface CutEdgeMarker {
  /** Local cell coordinates of the sliced edge */
  x: number;
  y: number;
  /** Which face of that cell was sliced open */
  side: CutSide;
  /** Optional slime blood color oozing out of this wound */
  bloodColor?: MonsterColorId;
}

export interface Cell {
  x: number;
  y: number;
}

export interface StitchedEdge {
  /** Local cell A coordinates */
  ax: number;
  ay: number;
  /** Local cell B coordinates */
  bx: number;
  by: number;
  /** True when stitching cells of different colors ("Daur Ulang" / Frankenstein) */
  isFrankenstein: boolean;
}

export type FaceMood =
  | 'happy'
  | 'sleepy'
  | 'curious'
  | 'panic'
  | 'wince'
  | 'sad'
  | 'frankenstein'
  | 'celebrate';

export interface MonsterBlock {
  id: string;
  /** Normalized local cells (min x = 0, min y = 0) */
  cells: Cell[];
  /** Per-cell color matching cells[] index-for-index */
  cellColors: MonsterColorId[];
  /** Primary display color (majority or first cell) */
  primaryColor: MonsterColorId;
  /** Decorative monster theme */
  theme?: MonsterThemeId;
  /** Optional sub-variant index for extra visual variety */
  variant?: number;
  /** Grid coordinates if placed inside the board; null when resting in tabletop tray */
  boardX: number | null;
  boardY: number | null;
  /** World-space position in logical layout units */
  worldX: number;
  worldY: number;
  /** Smooth visual interpolation target for snapping/returning */
  renderX: number;
  renderY: number;
  /** Visual lift (0 = resting, 1 = lifted/dragged) */
  lift: number;
  /** Stitched internal edges (visible surgical X-stitches!) */
  stitchedEdges: StitchedEdge[];
  /** Exposed cut wound edges showing pale inner flesh & oozing slime beads */
  cutEdges?: CutEdgeMarker[];
  /** True once cut: monster stays gloomy/sad until the level puzzle is completed */
  traumatized?: boolean;
  /** True once 2+ different colors have been sewn together into this block */
  isFrankenstein: boolean;
  /** Unique personality seed for blinking, arms, eyes, cheeks */
  seed: number;
  /** Temporary mood timer (e.g. wince when neighbor is cut!) */
  moodOverride: FaceMood | null;
  moodTimer: number;
  /** Subtle squash & stretch scale */
  scaleX: number;
  scaleY: number;
  /** Wiggle intensity (0..1) */
  wiggle: number;
  /** Last valid tray position for returning if a cut is cancelled */
  prevBoardX: number | null;
  prevBoardY: number | null;
  prevWorldX: number;
  prevWorldY: number;
}

export interface BoardLayout {
  cols: number;
  rows: number;
  /** Boolean mask [row][col]: true = playable recessed cavity inside wood frame */
  mask: boolean[][];
  /** Total playable cells */
  totalCells: number;
}

export interface TargetHint {
  cells: Cell[];
  colorId: MonsterColorId;
  blockHint?: string;
}

export interface CutLine {
  axis: 'vertical' | 'horizontal';
  index: number;
}

export interface CutPlan {
  blockId: string;
  lines: CutLine[];
  dropBoardX: number;
  dropBoardY: number;
  source: 'overlap' | 'manual';
  progress: number;
  isSlicing: boolean;
}

export interface StitchSeam {
  blockAId: string;
  blockBId: string;
  midX: number;
  midY: number;
  segments: Array<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    ax: number;
    ay: number;
    bx: number;
    by: number;
  }>;
  isFrankenstein: boolean;
  colorA: MonsterColorId;
  colorB: MonsterColorId;
}

export interface SplatterDecal {
  id: number;
  x: number;
  y: number;
  radius: number;
  color: string;
  darkColor: string;
  alpha: number;
  rotation: number;
  blobs: Array<{ dx: number; dy: number; r: number }>;
  attachedBlockId?: string;
  localX?: number;
  localY?: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'blood' | 'spark' | 'confetti' | 'thread' | 'sweat';
  rotation: number;
  vRot: number;
}

export interface FloatingText {
  text: string;
  subtext?: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  stroke: string;
  scale: number;
}

export interface StitchAnimation {
  seam: StitchSeam;
  progress: number;
  duration: number;
  committed: boolean;
}

export interface LevelDefinition {
  level: number;
  seed: number;
  board: BoardLayout;
  solution: Array<{
    cells: Cell[];
    colorId: MonsterColorId;
  }>;
  initialBlocks: Array<{
    cells: Cell[];
    cellColors: MonsterColorId[];
    theme?: MonsterThemeId;
    variant?: number;
    isFrankenstein?: boolean;
    stitchedEdges?: StitchedEdge[];
    trayIndex: number;
    boardX?: number;
    boardY?: number;
    hintLabel?: string;
  }>;
  cutOpportunities: number;
  stitchOpportunities: number;
}

export interface UndoSnapshot {
  blocks: MonsterBlock[];
  cuts: number;
  stitches: number;
  frankensteins: number;
  score: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  level: number;
  seed: number;
  score: number;
  bestScore: number;
  filledCells: number;
  totalCells: number;
  cuts: number;
  stitches: number;
  frankensteins: number;
  elapsedSeconds: number;
  tool: ToolMode;
  muted: boolean;
  canUndo: boolean;
  canRotate: boolean;
  inCutMode: boolean;
  cutSource: 'overlap' | 'manual' | null;
  cutTool?: CutToolId;
  cutTechnique?: CutTechnique;
  cutPreviewIsFrankenstein?: boolean;
  /** True while an interactive cut session (overlap or manual) is active */
  cutActive?: boolean;
  /** Normalized slice progress 0..1 */
  cutProgress?: number;
  /** True while player is actively holding pointer/button/key to advance blade */
  cutHolding?: boolean;
  /** True once blade physically contacts monster flesh (scream/cry/bleed starts!) */
  cutEnteredFlesh?: boolean;
  activeBlockCount: number;
  stitchSeamCount: number;
  frankensteinSeamCount: number;
  hintMessage: string | null;
  isNewBest: boolean;
  /** True when tabletop has no empty spot left to spawn a new block */
  spawnBlocked?: boolean;
}
