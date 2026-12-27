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
  | 'plain'
  | 'jelly'
  | 'earth'
  | 'strawberry'
  | 'ocean'
  | 'cat'
  | 'dessert'
  | 'dog'
  | 'fruit'
  | 'animal';

export type CutToolId = 'scissors' | 'knife';
export type CutTechnique = 'snip' | 'slice' | 'chop';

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
  /** Decorative monster theme (earth, strawberry, ocean, cat, dessert, dog, fruit, animal, jelly, plain) */
  theme?: MonsterThemeId;
  /** Optional sub-variant index for extra visual variety */
  variant?: number;
  /** Grid coordinates if placed inside the board; null when resting in tabletop tray */
  boardX: number | null;
  boardY: number | null;
  /** World-space position in logical layout units (top-left of cell 0,0) */
  worldX: number;
  worldY: number;
  /** Smooth visual interpolation target for snapping/returning */
  renderX: number;
  renderY: number;
  /** Visual lift (0 = resting, 1 = lifted/dragged) */
  lift: number;
  /** Stitched internal edges (visible surgical X-stitches!) */
  stitchedEdges: StitchedEdge[];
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
  /** Axis perpendicular to the cut: 'vertical' cuts between col x-1 and x; 'horizontal' cuts between row y-1 and y */
  axis: 'vertical' | 'horizontal';
  /** Cut coordinate in block-local integer cell boundary space */
  index: number;
}

export interface CutPlan {
  blockId: string;
  /** One or more lines that separate overlapping/out-of-bounds cells from fitting cells */
  lines: CutLine[];
  /** Position on board where the player tried to drop it */
  dropBoardX: number;
  dropBoardY: number;
  /** Exact source trigger */
  source: 'overlap' | 'manual';
  /** Interactive progress along the primary cut line (0..1) */
  progress: number;
  /** Whether the user is actively slicing/dragging scissors */
  isSlicing: boolean;
}

export interface StitchSeam {
  blockAId: string;
  blockBId: string;
  /** World-space midpoint of the seam */
  midX: number;
  midY: number;
  /** Segment endpoints in world-space for drawing glowing thread line */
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
  /** True when the two blocks have different colors => "Daur Ulang" Frankenstein! */
  isFrankenstein: boolean;
  /** Color previews */
  colorA: MonsterColorId;
  colorB: MonsterColorId;
}

export interface SplatterDecal {
  id: number;
  /** World-space coordinates (stored relative to board/table layout) */
  x: number;
  y: number;
  radius: number;
  color: string;
  darkColor: string;
  alpha: number;
  rotation: number;
  blobs: Array<{ dx: number; dy: number; r: number }>;
  /** Optional target block id so splatters stick onto neighboring blocks too! */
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
  progress: number; // 0..1
  duration: number;
  committed: boolean;
}

export interface LevelDefinition {
  level: number;
  seed: number;
  board: BoardLayout;
  /** Guaranteed solvable solution regions (used for hints and procedural verification) */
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
  /** Number of intentional cut puzzles embedded in this level */
  cutOpportunities: number;
  /** Number of intentional mismatched stitch puzzles embedded in this level */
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
  activeBlockCount: number;
  stitchSeamCount: number;
  frankensteinSeamCount: number;
  hintMessage: string | null;
  isNewBest: boolean;
}
