import { SoundEffects } from './audio';
import {
  calculateBestScore,
  calculateLevelBonus,
  computeBoardOccupancy,
  evaluateDropOnBoard,
  isBoardComplete,
} from './gameLogic';
import {
  cellKey,
  computePrimaryColor,
  findBestCutLineForMask,
  findSharedCellEdges,
  getBlockBounds,
  getValidCutLines,
  isMultiColor,
  mergeBlocks,
  rotateBlockCW,
  sliceBlockAlongLine,
  sliceCellsByKeepMask,
} from './geometry';
import { generateLevel } from './levelGen';
import { MONSTER_PALETTES } from './palette';
import { renderGameScene, SceneLayout } from './renderer';
import {
  CutLine,
  CutPlan,
  FloatingText,
  GamePhase,
  GameSnapshot,
  LevelDefinition,
  MonsterBlock,
  Particle,
  SplatterDecal,
  StitchAnimation,
  StitchSeam,
  TargetHint,
  ToolMode,
  UndoSnapshot,
} from './types';

const STORAGE_BEST_KEY = 'potong_jahit_best_v1';
const STORAGE_LEVEL_KEY = 'potong_jahit_level_v1';
const PARTICLE_POOL_SIZE = 220;

export class MonsterPuzzleEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onSnapshot: (snap: GameSnapshot) => void;
  private sfx = new SoundEffects();

  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private lastTs = 0;
  private time = 0;
  private hitstopTimer = 0;

  private phase: GamePhase = 'title';
  private level = 1;
  private customSeed: number | undefined;
  private levelDef!: LevelDefinition;
  private blocks: MonsterBlock[] = [];
  private splatters: SplatterDecal[] = [];
  private floatingTexts: FloatingText[] = [];
  private particles: Particle[] = [];
  private particleCursor = 0;

  private tool: ToolMode = 'move';
  private score = 0;
  private bestScore = 0;
  private isNewBest = false;
  private cuts = 0;
  private stitches = 0;
  private frankensteins = 0;
  private elapsedSeconds = 0;
  private victoryPulse = 0;

  private undoStack: UndoSnapshot[] = [];
  private idCounter = 1;
  private splatterIdCounter = 1;

  // Layout & Camera
  private layout: SceneLayout;
  private dpr = 1;
  private cameraZoom = 1;
  private targetZoom = 1;
  private cameraFocusX = 0;
  private cameraFocusY = 0;
  private targetFocusX = 0;
  private targetFocusY = 0;
  private trauma = 0;

  // Pointer & interaction
  private pointerX = 0;
  private pointerY = 0;
  private draggingBlockId: string | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private selectedBlockId: string | null = null;
  private hoveredBlockId: string | null = null;
  private hoverDropPos: { x: number; y: number; keepMask: boolean[]; fitsCleanly: boolean } | null = null;
  private overBin = false;

  // Cut Mode state
  private cutPlan: CutPlan | null = null;
  private manualCutHover: { blockId: string; line: CutLine } | null = null;
  private cutAutoAnim = false;

  // Stitch Mode state
  private stitchSeams: StitchSeam[] = [];
  private hoveredSeam: StitchSeam | null = null;
  private stitchAnim: StitchAnimation | null = null;

  // Hint state
  private hint: TargetHint | null = null;
  private hintMessage: string | null = null;
  private hintTimer = 0;

  // Snapshot throttle
  private lastSnapSecond = -1;

  // Bound event listeners
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;

  constructor(canvas: HTMLCanvasElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.onSnapshot = onSnapshot;

    // Load saved best score & level safely
    try {
      const savedBest = Number(localStorage.getItem(STORAGE_BEST_KEY) || '0');
      if (Number.isFinite(savedBest) && savedBest > 0) this.bestScore = savedBest;
      const savedLvl = Number(localStorage.getItem(STORAGE_LEVEL_KEY) || '1');
      if (Number.isFinite(savedLvl) && savedLvl >= 1) this.level = Math.floor(savedLvl);
    } catch {
      // Ignore storage errors in private iframes
    }

    // Pre-allocate pooled particle ring buffer (zero GC during gameplay!)
    this.particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      color: '#fff',
      alpha: 1,
      life: 0,
      maxLife: 1,
      gravity: 400,
      kind: 'blood',
      rotation: 0,
      vRot: 0,
    }));

    this.layout = this.computeLayout(1280, 720, { cols: 4, rows: 4, mask: [], totalCells: 16 });
    this.loadLevel(this.level);

    // Check ?autostart=1 for instant playable mode
    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    if (autostart) {
      this.setPhase('playing');
    } else {
      this.setPhase('title');
    }

    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => {
      e.preventDefault();
      if (this.phase === 'playing' && !this.cutPlan && (this.draggingBlockId || this.selectedBlockId || this.hoveredBlockId)) {
        const target = this.draggingBlockId ?? this.hoveredBlockId ?? this.selectedBlockId;
        if (target) this.rotateBlockById(target);
      }
    };
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onBlurBound = () => {
      this.draggingBlockId = null;
      this.hoverDropPos = null;
      if (this.cutPlan) this.cutPlan.isSlicing = false;
    };

    this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    this.canvas.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('blur', this.onBlurBound);

    this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
    this.resizeObserver.observe(this.canvas);
    this.resizeCanvas();

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop.bind(this));
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    this.canvas.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('blur', this.onBlurBound);
  }

  // ===== Public Control API called by React shell =====

  public startGame(): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    this.setPhase('playing');
    this.canvas.focus?.();
  }

  public setPhase(next: GamePhase): void {
    this.phase = next;
    document.body.dataset.state = next === 'victory' ? 'gameover' : next;
    if (next === 'playing') {
      this.targetZoom = 1;
      this.targetFocusX = this.layout.width / 2;
      this.targetFocusY = this.layout.height / 2;
    }
    this.emitSnapshot();
  }

  public setTool(tool: ToolMode): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    if (this.cutPlan && tool !== 'cut') {
      this.cancelCutMode();
    }
    this.tool = tool;
    this.manualCutHover = null;
    if (tool === 'stitch') {
      this.recomputeStitchSeams();
    }
    this.emitSnapshot();
  }

  public togglePause(): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    if (this.phase === 'playing') this.setPhase('paused');
    else if (this.phase === 'paused') this.setPhase('playing');
  }

  public toggleMute(): void {
    this.sfx.setMuted(!this.sfx.isMuted());
    if (!this.sfx.isMuted()) {
      this.sfx.unlock();
      this.sfx.playUiClick();
    }
    this.emitSnapshot();
  }

  public restartLevel(): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    this.loadLevel(this.level, this.customSeed);
    this.setPhase('playing');
  }

  public nextLevel(): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    this.level += 1;
    this.customSeed = undefined;
    try {
      localStorage.setItem(STORAGE_LEVEL_KEY, String(this.level));
    } catch {
      // ignore
    }
    this.loadLevel(this.level);
    this.setPhase('playing');
  }

  public generateRandomLevel(): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    this.customSeed = Math.floor(Math.random() * 900000) + 1000;
    this.loadLevel(this.level, this.customSeed);
    this.setPhase('playing');
  }

  public goToTitle(): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    this.cancelCutMode();
    this.setPhase('title');
  }

  public rotateSelected(): void {
    this.sfx.unlock();
    const targetId = this.selectedBlockId ?? this.blocks.find((b) => b.boardX === null)?.id;
    if (targetId) {
      this.rotateBlockById(targetId);
    }
  }

  public undo(): void {
    this.sfx.unlock();
    if (this.cutPlan) {
      this.cancelCutMode();
      return;
    }
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.sfx.playRotate();
    this.blocks = prev.blocks.map((b) => ({
      ...b,
      cells: b.cells.map((c) => ({ ...c })),
      cellColors: [...b.cellColors],
      stitchedEdges: b.stitchedEdges.map((e) => ({ ...e })),
    }));
    this.cuts = prev.cuts;
    this.stitches = prev.stitches;
    this.frankensteins = prev.frankensteins;
    this.score = prev.score;
    this.syncBlockPositionsImmediate();
    this.recomputeStitchSeams();
    this.emitSnapshot();
  }

  public triggerHint(): void {
    this.sfx.unlock();
    this.sfx.playUiClick();
    if (this.cutPlan) return;

    // 1. If in Stitch mode or there's an obvious Frankenstein seam, highlight it!
    this.recomputeStitchSeams();
    const frankSeam = this.stitchSeams.find((s) => s.isFrankenstein);
    if (frankSeam && this.tool === 'stitch') {
      this.hintMessage = 'Klik tombol "DAUR ULANG" untuk menjahit potongan beda warna!';
      this.hintTimer = 4.0;
      this.spawnFloatingText('Jahit di sini!', undefined, frankSeam.midX, frankSeam.midY - 24, '#b8ff5c', '#18421f', 0.95);
      this.emitSnapshot();
      return;
    }

    // 2. Otherwise show an uncovered solution region on the board
    const occ = computeBoardOccupancy(this.levelDef.board, this.blocks);
    const uncovered = this.levelDef.solution.find((sol) =>
      sol.cells.some((c) => !occ.coveredKeys.has(cellKey(c.x, c.y)))
    );
    if (uncovered) {
      this.hint = {
        cells: uncovered.cells,
        colorId: uncovered.colorId,
      };
      this.hintMessage = this.levelDef.cutOpportunities > 0 && this.cuts === 0
        ? 'Tarik balok berlebih ke papan untuk memotongnya dengan Gunting!'
        : this.frankensteins === 0 && this.levelDef.stitchOpportunities > 0
        ? 'Pilih alat Jahit lalu dekatkan dua potongan untuk Daur Ulang!'
        : 'Isi area bergaris putus-putus hingga semua kotak tertutup rapat.';
      this.hintTimer = 4.5;
      this.emitSnapshot();
    }
  }

  public confirmCut(): void {
    if (!this.cutPlan || this.cutAutoAnim) return;
    this.sfx.unlock();
    this.cutAutoAnim = true;
    this.cutPlan.isSlicing = true;
  }

  public cancelCutMode(): void {
    if (!this.cutPlan) return;
    const block = this.blocks.find((b) => b.id === this.cutPlan!.blockId);
    if (block) {
      block.boardX = block.prevBoardX;
      block.boardY = block.prevBoardY;
      block.worldX = block.prevWorldX;
      block.worldY = block.prevWorldY;
      block.moodOverride = null;
      block.moodTimer = 0;
    }
    this.cutPlan = null;
    this.cutAutoAnim = false;
    this.targetZoom = 1;
    this.targetFocusX = this.layout.width / 2;
    this.targetFocusY = this.layout.height / 2;
    this.emitSnapshot();
  }

  // ===== Level Loading & Layout =====

  private loadLevel(level: number, seedOverride?: number): void {
    this.levelDef = generateLevel(level, seedOverride);
    this.splatters = [];
    this.floatingTexts = [];
    this.undoStack = [];
    this.draggingBlockId = null;
    this.selectedBlockId = null;
    this.hoveredBlockId = null;
    this.hoverDropPos = null;
    this.cutPlan = null;
    this.cutAutoAnim = false;
    this.stitchAnim = null;
    this.hint = null;
    this.hintMessage = null;
    this.hintTimer = 0;
    this.cuts = 0;
    this.stitches = 0;
    this.frankensteins = 0;
    this.elapsedSeconds = 0;
    this.victoryPulse = 0;
    this.isNewBest = false;
    this.tool = 'move';

    this.resizeCanvas();

    const trayItems = this.levelDef.initialBlocks.filter((b) => b.trayIndex >= 0);
    const placedItems = this.levelDef.initialBlocks.filter((b) => b.trayIndex < 0);

    this.blocks = [];
    // Create pre-placed board blocks
    for (const def of placedItems) {
      const bx = def.boardX ?? 0;
      const by = def.boardY ?? 0;
      const wx = this.layout.boardX + bx * this.layout.cellSize;
      const wy = this.layout.boardY + by * this.layout.cellSize;
      this.blocks.push({
        id: `blk_${this.idCounter++}`,
        cells: def.cells.map((c) => ({ ...c })),
        cellColors: [...def.cellColors],
        primaryColor: computePrimaryColor(def.cellColors),
        boardX: bx,
        boardY: by,
        worldX: wx,
        worldY: wy,
        renderX: wx,
        renderY: wy,
        lift: 0,
        stitchedEdges: def.stitchedEdges ? def.stitchedEdges.map((e) => ({ ...e })) : [],
        isFrankenstein: isMultiColor(def.cellColors),
        seed: this.idCounter * 17 + level * 7,
        moodOverride: null,
        moodTimer: 0,
        scaleX: 1,
        scaleY: 1,
        wiggle: 0,
        prevBoardX: bx,
        prevBoardY: by,
        prevWorldX: wx,
        prevWorldY: wy,
      });
    }

    // Create tray blocks arranged cleanly without overlapping!
    trayItems.forEach((def, idx) => {
      const blk: MonsterBlock = {
        id: `blk_${this.idCounter++}`,
        cells: def.cells.map((c) => ({ ...c })),
        cellColors: [...def.cellColors],
        primaryColor: computePrimaryColor(def.cellColors),
        boardX: null,
        boardY: null,
        worldX: 0,
        worldY: 0,
        renderX: 0,
        renderY: 0,
        lift: 0,
        stitchedEdges: def.stitchedEdges ? def.stitchedEdges.map((e) => ({ ...e })) : [],
        isFrankenstein: isMultiColor(def.cellColors),
        seed: this.idCounter * 23 + idx * 13,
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
      this.blocks.push(blk);
    });

    this.arrangeTrayBlocks(true);
    this.recomputeStitchSeams();
    this.targetZoom = 1;
    this.cameraZoom = 1;
    this.targetFocusX = this.layout.width / 2;
    this.targetFocusY = this.layout.height / 2;
    this.cameraFocusX = this.layout.width / 2;
    this.cameraFocusY = this.layout.height / 2;
    this.emitSnapshot();
  }

  private computeLayout(width: number, height: number, board: LevelDefinition['board']): SceneLayout {
    const isCompact = width < 760;
    const topSafe = isCompact ? 68 : 96;
    const bottomSafe = isCompact ? 86 : 96;
    const sidePad = isCompact ? 16 : 44;
    const availW = Math.max(240, width - sidePad * 2);
    const availH = Math.max(240, height - topSafe - bottomSafe);

    if (isCompact) {
      const boardBudgetH = availH * 0.44;
      const cellSize = Math.max(
        34,
        Math.min(
          52,
          Math.floor(Math.min((availW - 44) / board.cols, (boardBudgetH - 36) / board.rows))
        )
      );
      const boardW = board.cols * cellSize;
      const boardH = board.rows * cellSize;
      const boardX = Math.round((width - boardW) / 2);
      const boardY = Math.round(topSafe + 18);
      const trayY = boardY + boardH + 34;
      const trayH = Math.max(120, height - bottomSafe - trayY - 8);
      const binW = 90;
      const binH = 64;
      return {
        width,
        height,
        cellSize,
        boardX,
        boardY,
        boardW,
        boardH,
        trayX: sidePad,
        trayY,
        trayW: availW,
        trayH,
        binX: width - sidePad - binW,
        binY: height - bottomSafe - binH - 4,
        binW,
        binH,
        isCompact,
      };
    }

    // Desktop side-by-side layout matching the attached video with generous breathing room!
    const boardAreaW = availW * 0.40;
    const cellSize = Math.max(
      44,
      Math.min(
        68,
        Math.floor(Math.min((boardAreaW - 56) / board.cols, (availH - 56) / board.rows))
      )
    );
    const boardW = board.cols * cellSize;
    const boardH = board.rows * cellSize;
    const boardX = Math.round(sidePad + Math.max(24, (boardAreaW - boardW) * 0.45));
    const boardY = Math.round(topSafe + (availH - boardH) * 0.54);

    const trayX = boardX + boardW + 68;
    const trayW = Math.max(260, width - sidePad - trayX);
    const trayY = topSafe + 42;
    const trayH = availH - 52;

    const binW = 114;
    const binH = 80;
    const binX = width - sidePad - binW;
    const binY = height - bottomSafe - binH - 4;

    return {
      width,
      height,
      cellSize,
      boardX,
      boardY,
      boardW,
      boardH,
      trayX,
      trayY,
      trayW,
      trayH,
      binX,
      binY,
      binW,
      binH,
      isCompact,
    };
  }

  private arrangeTrayBlocks(immediate: boolean): void {
    const trayBlocks = this.blocks.filter((b) => b.boardX === null);
    if (trayBlocks.length === 0) return;

    const { trayX, trayY, trayW, cellSize, isCompact } = this.layout;
    // Generous horizontal & vertical padding so cute waving monster arms NEVER overlap neighbors!
    const gapX = Math.max(isCompact ? 24 : 46, Math.round(cellSize * (isCompact ? 0.58 : 0.82)));
    const gapY = Math.max(isCompact ? 22 : 42, Math.round(cellSize * (isCompact ? 0.52 : 0.68)));
    const padLeft = isCompact ? 18 : 28;
    const padTop = isCompact ? 14 : 36;
    const maxCols = isCompact ? 3 : 2;
    const rightEdge = trayX + trayW - (isCompact ? 12 : 24);

    let curX = trayX + padLeft;
    let curY = trayY + padTop;
    let rowMaxH = 0;
    let colIdx = 0;

    for (const blk of trayBlocks) {
      const bounds = getBlockBounds(blk.cells);
      const bw = bounds.width * cellSize;
      const bh = bounds.height * cellSize;

      if (colIdx > 0 && (colIdx >= maxCols || curX + bw > rightEdge)) {
        curX = trayX + padLeft;
        curY += rowMaxH + gapY;
        rowMaxH = 0;
        colIdx = 0;
      }

      blk.worldX = curX;
      blk.worldY = curY;
      blk.prevWorldX = curX;
      blk.prevWorldY = curY;
      if (immediate) {
        blk.renderX = curX;
        blk.renderY = curY;
      }

      curX += bw + gapX;
      rowMaxH = Math.max(rowMaxH, bh);
      colIdx++;
    }
  }

  private syncBlockPositionsImmediate(): void {
    for (const blk of this.blocks) {
      if (blk.boardX !== null && blk.boardY !== null) {
        blk.worldX = this.layout.boardX + blk.boardX * this.layout.cellSize;
        blk.worldY = this.layout.boardY + blk.boardY * this.layout.cellSize;
        blk.renderX = blk.worldX;
        blk.renderY = blk.worldY;
      }
    }
  }

  private resizeCanvas(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || window.innerWidth));
    const h = Math.max(320, Math.round(rect.height || window.innerHeight));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const prevCell = this.layout?.cellSize || 54;
    const prevTrayX = this.layout?.trayX || 0;
    const prevTrayY = this.layout?.trayY || 0;
    this.layout = this.computeLayout(w, h, this.levelDef?.board ?? { cols: 4, rows: 4, mask: [], totalCells: 16 });

    if (this.blocks.length > 0) {
      // Keep board-placed blocks pinned to cells; cleanly re-layout untouched tray on resize
      const ratio = this.layout.cellSize / prevCell;
      if (this.undoStack.length === 0 && !this.draggingBlockId && !this.cutPlan) {
        this.syncBlockPositionsImmediate();
        this.arrangeTrayBlocks(true);
      } else {
        for (const blk of this.blocks) {
          if (blk.boardX !== null && blk.boardY !== null) {
            blk.worldX = this.layout.boardX + blk.boardX * this.layout.cellSize;
            blk.worldY = this.layout.boardY + blk.boardY * this.layout.cellSize;
            blk.renderX = blk.worldX;
            blk.renderY = blk.worldY;
          } else if (Math.abs(ratio - 1) > 0.05 || Math.abs(this.layout.trayX - prevTrayX) > 40 || Math.abs(this.layout.trayY - prevTrayY) > 40) {
            blk.worldX = Math.max(12, Math.min(w - 90, this.layout.trayX + (blk.worldX - prevTrayX) * ratio));
            blk.worldY = Math.max(70, Math.min(h - 110, this.layout.trayY + (blk.worldY - prevTrayY) * ratio));
            blk.renderX = blk.worldX;
            blk.renderY = blk.worldY;
          }
        }
      }
      this.recomputeStitchSeams();
    }

    if (!this.cutPlan) {
      this.targetFocusX = w / 2;
      this.targetFocusY = h / 2;
      this.cameraFocusX = w / 2;
      this.cameraFocusY = h / 2;
    }
  }

  // ===== Coordinate Helpers =====

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cx = this.layout.width / 2;
    const cy = this.layout.height / 2;
    return {
      x: (sx - cx) / this.cameraZoom + this.cameraFocusX,
      y: (sy - cy) / this.cameraZoom + this.cameraFocusY,
    };
  }

  private hitTestBlock(wx: number, wy: number): MonsterBlock | null {
    const { cellSize } = this.layout;
    // Check topmost blocks first (tray blocks above board blocks)
    const ordered = [...this.blocks].sort((a, b) => (a.boardX === null ? -1 : 1) - (b.boardX === null ? -1 : 1));
    for (const blk of ordered) {
      for (const c of blk.cells) {
        const x = blk.renderX + c.x * cellSize;
        const y = blk.renderY + c.y * cellSize;
        if (wx >= x - 4 && wx <= x + cellSize + 4 && wy >= y - 4 && wy <= y + cellSize + 4) {
          return blk;
        }
      }
    }
    return null;
  }

  private isInsideBin(wx: number, wy: number): boolean {
    const { binX, binY, binW, binH } = this.layout;
    return wx >= binX - 10 && wx <= binX + binW + 10 && wy >= binY - 10 && wy <= binY + binH + 10;
  }

  // ===== Undo Stack =====

  private pushUndo(): void {
    const snap: UndoSnapshot = {
      blocks: this.blocks.map((b) => ({
        ...b,
        cells: b.cells.map((c) => ({ ...c })),
        cellColors: [...b.cellColors],
        stitchedEdges: b.stitchedEdges.map((e) => ({ ...e })),
      })),
      cuts: this.cuts,
      stitches: this.stitches,
      frankensteins: this.frankensteins,
      score: this.score,
    };
    this.undoStack.push(snap);
    if (this.undoStack.length > 30) this.undoStack.shift();
  }

  // ===== Pointer & Keyboard Handlers =====

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.phase === 'title') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (this.phase === 'victory') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.nextLevel();
      }
      return;
    }

    if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
      e.preventDefault();
      if (this.cutPlan) this.cancelCutMode();
      else this.togglePause();
      return;
    }

    if (e.key.toLowerCase() === 'm') {
      this.toggleMute();
      return;
    }

    if (this.phase !== 'playing') return;

    if (this.cutPlan && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      this.confirmCut();
      return;
    }

    const k = e.key.toLowerCase();
    if (k === 'v' || k === '1') this.setTool('move');
    else if (k === 'c' || k === '2') this.setTool('cut');
    else if (k === 's' || k === '3') this.setTool('stitch');
    else if (k === 'r') this.rotateSelected();
    else if (k === 'z') this.undo();
    else if (k === 'h') this.triggerHint();
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button === 2) return; // handled by contextmenu
    this.sfx.unlock();
    const { x, y } = this.screenToWorld(e.clientX, e.clientY);
    this.pointerX = x;
    this.pointerY = y;

    if (this.phase !== 'playing' || this.stitchAnim) return;

    // In Cut Mode zoom: clicking/dragging starts slicing the monster right along the dotted line!
    if (this.cutPlan) {
      this.cutPlan.isSlicing = true;
      this.cutAutoAnim = true;
      return;
    }

    // In Stitch Mode: check if clicking near a glowing seam!
    if (this.tool === 'stitch') {
      const seam = this.findNearestSeam(x, y, 48);
      if (seam) {
        this.beginStitch(seam);
        return;
      }
    }

    // In Cut Mode (manual scissors tool): slice any clicked block cleanly!
    if (this.tool === 'cut') {
      const target = this.hitTestBlock(x, y);
      if (target && target.cells.length >= 2) {
        const line = this.findClosestCutLineOnBlock(target, x, y);
        if (line) {
          this.performManualCut(target, line);
          return;
        }
      }
      return;
    }

    // Default Move mode: grab block!
    const hit = this.hitTestBlock(x, y);
    if (hit) {
      this.selectedBlockId = hit.id;
      this.draggingBlockId = hit.id;
      this.dragOffsetX = x - hit.renderX;
      this.dragOffsetY = y - hit.renderY;
      hit.prevBoardX = hit.boardX;
      hit.prevBoardY = hit.boardY;
      hit.prevWorldX = hit.worldX;
      hit.prevWorldY = hit.worldY;
      hit.scaleX = 1.08;
      hit.scaleY = 0.94;
      this.sfx.playPickup();
      this.emitSnapshot();
    } else {
      this.selectedBlockId = null;
      this.emitSnapshot();
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    const { x, y } = this.screenToWorld(e.clientX, e.clientY);
    this.pointerX = x;
    this.pointerY = y;

    if (this.phase !== 'playing' || this.cutPlan) return;

    if (this.draggingBlockId) {
      const blk = this.blocks.find((b) => b.id === this.draggingBlockId);
      if (!blk) return;
      blk.worldX = x - this.dragOffsetX;
      blk.worldY = y - this.dragOffsetY;
      blk.renderX = blk.worldX;
      blk.renderY = blk.worldY;
      this.overBin = this.isInsideBin(x, y);
      this.updateHoverDropGhost(blk);
      return;
    }

    if (this.tool === 'stitch') {
      this.hoveredSeam = this.findNearestSeam(x, y, 48);
      this.hoveredBlockId = null;
      return;
    }

    const hov = this.hitTestBlock(x, y);
    this.hoveredBlockId = hov?.id ?? null;

    if (this.tool === 'cut' && hov && hov.cells.length >= 2) {
      const line = this.findClosestCutLineOnBlock(hov, x, y);
      this.manualCutHover = line ? { blockId: hov.id, line } : null;
    } else {
      this.manualCutHover = null;
    }
  }

  private handlePointerUp(): void {
    if (!this.draggingBlockId) return;
    const blk = this.blocks.find((b) => b.id === this.draggingBlockId);
    this.draggingBlockId = null;
    this.hoverDropPos = null;
    if (!blk) return;

    // 1. Dropped onto the Scrap Recycling Bin (Tong Sisa)?
    if (this.overBin) {
      this.overBin = false;
      this.pushUndo();
      this.blocks = this.blocks.filter((b) => b.id !== blk.id);
      const pal = MONSTER_PALETTES[blk.primaryColor];
      this.spawnBurst(this.layout.binX + this.layout.binW / 2, this.layout.binY + 24, pal.top, 10, 'blood');
      this.spawnFloatingText('Daur Ulang!', 'Sisa dibersihkan', this.layout.binX + this.layout.binW / 2, this.layout.binY - 12, '#ffffff', '#2c6b45', 0.85);
      this.sfx.playDiscard();
      this.recomputeStitchSeams();
      this.emitSnapshot();
      return;
    }

    // 2. Check proximity to board for snapping / Cut Mode!
    const { boardX, boardY, cellSize } = this.layout;
    const dropX = Math.round((blk.worldX - boardX) / cellSize);
    const dropY = Math.round((blk.worldY - boardY) / cellSize);
    const evalRes = evaluateDropOnBoard(this.levelDef.board, this.blocks, blk, dropX, dropY);

    if (evalRes.validCount > 0) {
      if (evalRes.fitsCleanly) {
        // Perfect snug fit!
        this.pushUndo();
        blk.boardX = dropX;
        blk.boardY = dropY;
        blk.worldX = boardX + dropX * cellSize;
        blk.worldY = boardY + dropY * cellSize;
        blk.scaleX = 1.16;
        blk.scaleY = 0.86;
        blk.wiggle = 0.45;
        this.score += 15;
        this.sfx.playSnap(true);
        this.spawnBurst(
          blk.worldX + (getBlockBounds(blk.cells).width * cellSize) / 2,
          blk.worldY + (getBlockBounds(blk.cells).height * cellSize) / 2,
          MONSTER_PALETTES[blk.primaryColor].topLight,
          7,
          'spark'
        );
        this.recomputeStitchSeams();
        this.checkVictory();
        this.emitSnapshot();
        return;
      }

      // Overlaps another block OR sticks outside wooden board => Dramatic Cut Mode!
      const line = findBestCutLineForMask(blk.cells, evalRes.keepMask);
      if (line) {
        this.enterCutMode(blk, dropX, dropY, line);
        return;
      }
    }

    // 3. Dropped onto the tabletop tray — gently snap adjacent to a neighbor piece if very close!
    blk.boardX = null;
    blk.boardY = null;
    blk.scaleX = 1.1;
    blk.scaleY = 0.91;
    this.tryMagnetTrayNeighbor(blk);
    this.sfx.playSnap(false);
    this.recomputeStitchSeams();
    this.emitSnapshot();
  }

  private tryMagnetTrayNeighbor(blk: MonsterBlock): void {
    const { cellSize } = this.layout;
    let bestShiftX = 0;
    let bestShiftY = 0;
    let bestDist = cellSize * 0.48;

    for (const other of this.blocks) {
      if (other.id === blk.id || other.boardX !== null) continue;
      // Align blk relative to other on integer cell grid
      const relX = Math.round((blk.worldX - other.worldX) / cellSize);
      const relY = Math.round((blk.worldY - other.worldY) / cellSize);
      const snapWX = other.worldX + relX * cellSize;
      const snapWY = other.worldY + relY * cellSize;
      const d = Math.hypot(blk.worldX - snapWX, blk.worldY - snapWY);
      if (d < bestDist) {
        const shared = findSharedCellEdges(other.cells, 0, 0, blk.cells, relX, relY);
        if (shared.length > 0) {
          bestDist = d;
          bestShiftX = snapWX - blk.worldX;
          bestShiftY = snapWY - blk.worldY;
        }
      }
    }

    if (bestShiftX !== 0 || bestShiftY !== 0) {
      blk.worldX += bestShiftX;
      blk.worldY += bestShiftY;
      this.spawnFloatingText('Rapat!', 'Siap dijahit', blk.worldX + cellSize * 0.5, blk.worldY - 10, '#fff3b0', '#5a430c', 0.72);
    }

    // Keep safely inside viewport bounds
    blk.worldX = Math.max(10, Math.min(this.layout.width - cellSize, blk.worldX));
    blk.worldY = Math.max(66, Math.min(this.layout.height - 96, blk.worldY));
  }

  private updateHoverDropGhost(blk: MonsterBlock): void {
    const { boardX, boardY, cellSize } = this.layout;
    const dropX = Math.round((blk.worldX - boardX) / cellSize);
    const dropY = Math.round((blk.worldY - boardY) / cellSize);
    const evalRes = evaluateDropOnBoard(this.levelDef.board, this.blocks, blk, dropX, dropY);
    if (evalRes.validCount > 0) {
      this.hoverDropPos = {
        x: dropX,
        y: dropY,
        keepMask: evalRes.keepMask,
        fitsCleanly: evalRes.fitsCleanly,
      };
    } else {
      this.hoverDropPos = null;
    }
  }

  private rotateBlockById(id: string): void {
    const idx = this.blocks.findIndex((b) => b.id === id);
    if (idx < 0) return;
    const blk = this.blocks[idx];
    this.pushUndo();
    const rot = rotateBlockCW(blk);
    rot.scaleX = 1.15;
    rot.scaleY = 0.88;
    rot.wiggle = 0.35;
    // Keep roughly centered
    const oldB = getBlockBounds(blk.cells);
    const newB = getBlockBounds(rot.cells);
    rot.worldX = blk.worldX + ((oldB.width - newB.width) * this.layout.cellSize) / 2;
    rot.worldY = blk.worldY + ((oldB.height - newB.height) * this.layout.cellSize) / 2;
    rot.renderX = rot.worldX;
    rot.renderY = rot.worldY;
    if (rot.boardX !== null && rot.boardY !== null) {
      const evalRes = evaluateDropOnBoard(this.levelDef.board, this.blocks.filter((b) => b.id !== id), rot, rot.boardX, rot.boardY);
      if (!evalRes.fitsCleanly) {
        rot.boardX = null;
        rot.boardY = null;
      }
    }
    this.blocks[idx] = rot;
    this.sfx.playRotate();
    this.recomputeStitchSeams();
    this.emitSnapshot();
  }

  // ===== Cut Mode (Dramatic Zoom + Metallic Scissors + Blood Splatters!) =====

  private enterCutMode(blk: MonsterBlock, dropX: number, dropY: number, primaryLine: CutLine): void {
    const { boardX, boardY, cellSize } = this.layout;
    blk.worldX = boardX + dropX * cellSize;
    blk.worldY = boardY + dropY * cellSize;
    blk.renderX = blk.worldX;
    blk.renderY = blk.worldY;
    blk.moodOverride = 'panic';
    blk.moodTimer = 999;

    const bounds = getBlockBounds(blk.cells);
    const focusX = blk.worldX + (bounds.width * cellSize) / 2;
    const focusY = blk.worldY + (bounds.height * cellSize) / 2;

    this.cutPlan = {
      blockId: blk.id,
      lines: [primaryLine],
      dropBoardX: dropX,
      dropBoardY: dropY,
      source: 'overlap',
      progress: 0,
      isSlicing: false,
    };
    this.cutAutoAnim = false;

    // Dramatic zoom into the crying monster just like the reference video!
    this.targetZoom = this.layout.isCompact ? 1.32 : 1.48;
    this.targetFocusX = focusX;
    this.targetFocusY = focusY;
    this.trauma = 0.25;
    this.sfx.playPanic();
    this.emitSnapshot();
  }

  private completeOverlapCut(): void {
    const plan = this.cutPlan;
    if (!plan) return;
    const blk = this.blocks.find((b) => b.id === plan.blockId);
    if (!blk) {
      this.cutPlan = null;
      return;
    }

    this.pushUndo();
    const evalRes = evaluateDropOnBoard(this.levelDef.board, this.blocks, blk, plan.dropBoardX, plan.dropBoardY);
    const sliced = sliceCellsByKeepMask(blk.cells, blk.cellColors, blk.stitchedEdges, evalRes.keepMask);

    // Trigger juicy splatter explosion matching the block's color!
    const { boardX, boardY, cellSize } = this.layout;
    const bounds = getBlockBounds(blk.cells);
    const midX = blk.worldX + (bounds.width * cellSize) / 2;
    const midY = blk.worldY + (bounds.height * cellSize) / 2;
    this.spawnBloodSplatterExplosion(blk, midX, midY);

    // Make nearby neighboring blocks flinch/wince with crying faces!
    for (const nb of this.blocks) {
      if (nb.id === blk.id) continue;
      const nbB = getBlockBounds(nb.cells);
      const dist = Math.hypot(
        nb.renderX + (nbB.width * cellSize) / 2 - midX,
        nb.renderY + (nbB.height * cellSize) / 2 - midY
      );
      if (dist < cellSize * 3.8) {
        nb.moodOverride = 'wince';
        nb.moodTimer = 1.65;
        nb.wiggle = 0.7;
        // Sticky splatter decal right onto the poor neighbor!
        const pal = MONSTER_PALETTES[blk.primaryColor];
        this.splatters.push({
          id: this.splatterIdCounter++,
          x: 0,
          y: 0,
          radius: 5 + Math.random() * 6,
          color: pal.blood,
          darkColor: pal.bloodDark,
          alpha: 0.82,
          rotation: Math.random() * Math.PI * 2,
          blobs: [
            { dx: 7, dy: 2, r: 3 },
            { dx: -6, dy: 5, r: 2.5 },
          ],
          attachedBlockId: nb.id,
          localX: Math.max(8, Math.min(nbB.width * cellSize - 8, (Math.random() * nbB.width) * cellSize)),
          localY: Math.max(8, Math.min(nbB.height * cellSize - 8, (Math.random() * nbB.height) * cellSize)),
        });
      }
    }

    // Replace original block with kept piece(s) inside the board + trimmed leftover piece(s) popped onto tabletop tray!
    this.blocks = this.blocks.filter((b) => b.id !== blk.id);

    for (const k of sliced.kept) {
      const bx = plan.dropBoardX + k.shiftX;
      const by = plan.dropBoardY + k.shiftY;
      const wx = boardX + bx * cellSize;
      const wy = boardY + by * cellSize;
      this.blocks.push({
        id: `blk_${this.idCounter++}`,
        cells: k.cells,
        cellColors: k.cellColors,
        primaryColor: computePrimaryColor(k.cellColors),
        boardX: bx,
        boardY: by,
        worldX: wx,
        worldY: wy,
        renderX: wx,
        renderY: wy,
        lift: 0,
        stitchedEdges: k.stitchedEdges,
        isFrankenstein: isMultiColor(k.cellColors),
        seed: Math.floor(Math.random() * 999),
        moodOverride: 'wince',
        moodTimer: 1.5,
        scaleX: 1.22,
        scaleY: 0.8,
        wiggle: 0.85,
        prevBoardX: bx,
        prevBoardY: by,
        prevWorldX: wx,
        prevWorldY: wy,
      });
    }

    // Pop cut-off leftover pieces neatly onto the right tabletop tray so player can recycle/stitch them into Frankenstein blocks!
    sliced.removed.forEach((rem, idx) => {
      const targetX = this.layout.trayX + 18 + idx * (cellSize * 1.6);
      const targetY = this.layout.trayY + this.layout.trayH - cellSize * 2.2;
      const startX = blk.worldX + rem.shiftX * cellSize;
      const startY = blk.worldY + rem.shiftY * cellSize;
      this.blocks.push({
        id: `blk_${this.idCounter++}`,
        cells: rem.cells,
        cellColors: rem.cellColors,
        primaryColor: computePrimaryColor(rem.cellColors),
        boardX: null,
        boardY: null,
        worldX: Math.min(this.layout.width - cellSize - 16, targetX),
        worldY: Math.max(this.layout.trayY + 14, targetY),
        renderX: startX,
        renderY: startY,
        lift: 0.4,
        stitchedEdges: rem.stitchedEdges,
        isFrankenstein: isMultiColor(rem.cellColors),
        seed: Math.floor(Math.random() * 999),
        moodOverride: 'wince',
        moodTimer: 2.0,
        scaleX: 0.82,
        scaleY: 1.24,
        wiggle: 1,
        prevBoardX: null,
        prevBoardY: null,
        prevWorldX: targetX,
        prevWorldY: targetY,
      });
    });

    this.cuts += 1;
    this.score += 35;
    this.hitstopTimer = 0.065;
    this.trauma = 0.58;
    this.sfx.playCutSlice();
    this.spawnFloatingText('KRESS!', 'Terpotong rapi', midX, midY - 24, '#ffe97a', '#6e2309', 1.15);

    this.cutPlan = null;
    this.cutAutoAnim = false;
    this.targetZoom = 1;
    this.targetFocusX = this.layout.width / 2;
    this.targetFocusY = this.layout.height / 2;

    this.recomputeStitchSeams();
    this.checkVictory();
    this.emitSnapshot();
  }

  private findClosestCutLineOnBlock(blk: MonsterBlock, wx: number, wy: number): CutLine | null {
    const lines = getValidCutLines(blk);
    if (!lines.length) return null;
    const { cellSize } = this.layout;
    let best: CutLine | null = null;
    let bestDist = Infinity;
    for (const line of lines) {
      const dist =
        line.axis === 'vertical'
          ? Math.abs(wx - (blk.renderX + line.index * cellSize))
          : Math.abs(wy - (blk.renderY + line.index * cellSize));
      if (dist < bestDist) {
        bestDist = dist;
        best = line;
      }
    }
    return best;
  }

  private performManualCut(blk: MonsterBlock, line: CutLine): void {
    const parts = sliceBlockAlongLine(blk, line);
    if (parts.length < 2) return;

    this.pushUndo();
    const { cellSize } = this.layout;
    const bounds = getBlockBounds(blk.cells);
    const midX = blk.renderX + (line.axis === 'vertical' ? line.index * cellSize : (bounds.width * cellSize) / 2);
    const midY = blk.renderY + (line.axis === 'horizontal' ? line.index * cellSize : (bounds.height * cellSize) / 2);

    this.spawnBloodSplatterExplosion(blk, midX, midY);
    this.sfx.playCutSlice();
    this.hitstopTimer = 0.055;
    this.trauma = 0.42;

    this.blocks = this.blocks.filter((b) => b.id !== blk.id);
    parts.forEach((p, idx) => {
      const push = p.side === 'a' ? -18 : 18;
      const dx = line.axis === 'vertical' ? push : (idx % 2 === 0 ? -6 : 6);
      const dy = line.axis === 'horizontal' ? push : 0;
      const wx = blk.worldX + p.shiftX * cellSize + dx;
      const wy = blk.worldY + p.shiftY * cellSize + dy;
      this.blocks.push({
        id: `blk_${this.idCounter++}`,
        cells: p.cells,
        cellColors: p.cellColors,
        primaryColor: computePrimaryColor(p.cellColors),
        boardX: null,
        boardY: null,
        worldX: Math.max(12, Math.min(this.layout.width - cellSize - 10, wx)),
        worldY: Math.max(70, Math.min(this.layout.height - cellSize - 80, wy)),
        renderX: blk.renderX + p.shiftX * cellSize,
        renderY: blk.renderY + p.shiftY * cellSize,
        lift: 0.2,
        stitchedEdges: p.stitchedEdges,
        isFrankenstein: isMultiColor(p.cellColors),
        seed: Math.floor(Math.random() * 999),
        moodOverride: 'wince',
        moodTimer: 1.5,
        scaleX: 1.18,
        scaleY: 0.84,
        wiggle: 0.8,
        prevBoardX: null,
        prevBoardY: null,
        prevWorldX: wx,
        prevWorldY: wy,
      });
    });

    this.cuts += 1;
    this.score += 30;
    this.manualCutHover = null;
    this.spawnFloatingText('POTONG!', undefined, midX, midY - 18, '#ffe97a', '#6e2309', 1.0);
    this.recomputeStitchSeams();
    this.emitSnapshot();
  }

  // ===== Stitch Mode & Frankenstein "Daur Ulang" =====

  private recomputeStitchSeams(): void {
    const seams: StitchSeam[] = [];
    const { cellSize } = this.layout;

    for (let i = 0; i < this.blocks.length; i++) {
      const a = this.blocks[i];
      for (let j = i + 1; j < this.blocks.length; j++) {
        const b = this.blocks[j];
        // Allow stitching adjacent pieces either on the board OR sitting near each other on the tabletop tray!
        let offsetX = 0;
        let offsetY = 0;
        let validPair = false;

        if (a.boardX !== null && b.boardX !== null && a.boardY !== null && b.boardY !== null) {
          offsetX = b.boardX - a.boardX;
          offsetY = b.boardY - a.boardY;
          validPair = true;
        } else if (a.boardX === null && b.boardX === null) {
          const rx = Math.round((b.worldX - a.worldX) / cellSize);
          const ry = Math.round((b.worldY - a.worldY) / cellSize);
          const errX = Math.abs(b.worldX - (a.worldX + rx * cellSize));
          const errY = Math.abs(b.worldY - (a.worldY + ry * cellSize));
          if (errX < cellSize * 0.45 && errY < cellSize * 0.45) {
            offsetX = rx;
            offsetY = ry;
            validPair = true;
          }
        }

        if (!validPair) continue;

        const shared = findSharedCellEdges(a.cells, 0, 0, b.cells, offsetX, offsetY);
        if (shared.length === 0) continue;

        let sumX = 0;
        let sumY = 0;
        const segments = shared.map((e) => {
          const x1 = a.worldX + e.gx1 * cellSize;
          const y1 = a.worldY + e.gy1 * cellSize;
          const x2 = a.worldX + e.gx2 * cellSize;
          const y2 = a.worldY + e.gy2 * cellSize;
          sumX += (x1 + x2) / 2;
          sumY += (y1 + y2) / 2;
          return { x1, y1, x2, y2, ax: e.ax, ay: e.ay, bx: e.bx, by: e.by };
        });

        const distinctColors = new Set([...a.cellColors, ...b.cellColors]);
        seams.push({
          blockAId: a.id,
          blockBId: b.id,
          midX: sumX / segments.length,
          midY: sumY / segments.length,
          segments,
          isFrankenstein: distinctColors.size > 1,
          colorA: a.primaryColor,
          colorB: b.primaryColor,
        });
      }
    }

    this.stitchSeams = seams;
  }

  private findNearestSeam(wx: number, wy: number, maxDist: number): StitchSeam | null {
    let best: StitchSeam | null = null;
    let bestD = maxDist;
    for (const s of this.stitchSeams) {
      const d = Math.hypot(wx - s.midX, wy - s.midY);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private beginStitch(seam: StitchSeam): void {
    this.sfx.playStitchZip();
    this.stitchAnim = {
      seam,
      progress: 0,
      duration: 0.44,
      committed: false,
    };
    this.hoveredSeam = null;
  }

  private commitStitch(seam: StitchSeam): void {
    const a = this.blocks.find((b) => b.id === seam.blockAId);
    const b = this.blocks.find((b) => b.id === seam.blockBId);
    if (!a || !b) return;

    const { cellSize } = this.layout;
    const offsetBX =
      a.boardX !== null && b.boardX !== null
        ? b.boardX - a.boardX
        : Math.round((b.worldX - a.worldX) / cellSize);
    const offsetBY =
      a.boardY !== null && b.boardY !== null
        ? b.boardY - a.boardY
        : Math.round((b.worldY - a.worldY) / cellSize);

    this.pushUndo();
    const { merged, isFrankenstein } = mergeBlocks(a, b, offsetBX, offsetBY, `blk_${this.idCounter++}`);

    // Compute exact normalized world coordinate so merged block stays locked in place!
    const allMinX = Math.min(0, offsetBX);
    const allMinY = Math.min(0, offsetBY);
    if (merged.boardX !== null && merged.boardY !== null) {
      merged.worldX = this.layout.boardX + merged.boardX * cellSize;
      merged.worldY = this.layout.boardY + merged.boardY * cellSize;
    } else {
      merged.worldX = a.worldX + allMinX * cellSize;
      merged.worldY = a.worldY + allMinY * cellSize;
    }
    merged.renderX = merged.worldX;
    merged.renderY = merged.worldY;

    this.blocks = this.blocks.filter((blk) => blk.id !== a.id && blk.id !== b.id);
    this.blocks.push(merged);
    this.selectedBlockId = merged.id;

    this.stitches += 1;
    if (isFrankenstein) {
      this.frankensteins += 1;
      this.score += 120;
      this.trauma = 0.34;
      this.sfx.playFrankenstein();
      this.spawnBurst(seam.midX, seam.midY, '#b4ff5c', 18, 'spark');
      this.spawnBurst(seam.midX, seam.midY, '#ffe066', 10, 'spark');
      this.spawnFloatingText('DAUR ULANG!', 'Monster Frankenstein!', seam.midX, seam.midY - 26, '#c8ff66', '#184220', 1.15);
    } else {
      this.score += 45;
      this.sfx.playStitchComplete();
      this.spawnBurst(seam.midX, seam.midY, '#fff3bf', 10, 'spark');
      this.spawnFloatingText('TERJAHIT!', undefined, seam.midX, seam.midY - 22, '#fff5cc', '#6b4710', 0.96);
    }

    this.recomputeStitchSeams();
    this.checkVictory();
    this.emitSnapshot();
  }

  // ===== Victory =====

  private checkVictory(): void {
    if (this.phase !== 'playing') return;
    if (isBoardComplete(this.levelDef.board, this.blocks)) {
      const bonus = calculateLevelBonus({
        level: this.level,
        frankensteins: this.frankensteins,
        cuts: this.cuts,
        elapsedSeconds: this.elapsedSeconds,
      });
      this.score += bonus;
      const bestRes = calculateBestScore(this.score, this.bestScore);
      this.bestScore = bestRes.best;
      this.isNewBest = bestRes.isNewBest;
      try {
        localStorage.setItem(STORAGE_BEST_KEY, String(this.bestScore));
      } catch {
        // ignore
      }

      this.victoryPulse = 1;
      this.sfx.playVictory();
      const bx = this.layout.boardX + this.layout.boardW / 2;
      const by = this.layout.boardY + this.layout.boardH / 2;
      const confettiCols = ['#ffd447', '#f4675c', '#49b6f0', '#4ecf78', '#b17de8', '#f46ca8'];
      for (let i = 0; i < 65; i++) {
        this.spawnParticle({
          x: bx + (Math.random() - 0.5) * this.layout.boardW,
          y: by - Math.random() * 80,
          vx: (Math.random() - 0.5) * 420,
          vy: -160 - Math.random() * 280,
          size: 7 + Math.random() * 6,
          color: confettiCols[i % confettiCols.length],
          maxLife: 1.4 + Math.random() * 1.1,
          gravity: 480,
          kind: 'confetti',
        });
      }
      this.setPhase('victory');
    }
  }

  // ===== Particle & Splatter Spawners (Pooled Zero-GC) =====

  private spawnBloodSplatterExplosion(blk: MonsterBlock, x: number, y: number): void {
    const pal = MONSTER_PALETTES[blk.primaryColor];
    // Flying juicy color droplets!
    for (let i = 0; i < 24; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 270;
      this.spawnParticle({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 65,
        size: 3.5 + Math.random() * 6.5,
        color: i % 3 === 0 ? pal.bloodDark : pal.blood,
        maxLife: 0.45 + Math.random() * 0.45,
        gravity: 460,
        kind: 'blood',
      });
    }

    // Persistent splat decals on tabletop & board!
    const decalCount = 5 + Math.floor(Math.random() * 4);
    for (let i = 0; i < decalCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 24 + Math.random() * this.layout.cellSize * 2.1;
      const radius = 5 + Math.random() * 11;
      const blobs = Array.from({ length: 3 + Math.floor(Math.random() * 4) }, () => {
        const ba = Math.random() * Math.PI * 2;
        const bd = radius * (0.9 + Math.random() * 1.3);
        return { dx: Math.cos(ba) * bd, dy: Math.sin(ba) * bd, r: 2 + Math.random() * (radius * 0.45) };
      });
      this.splatters.push({
        id: this.splatterIdCounter++,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist,
        radius,
        color: pal.blood,
        darkColor: pal.bloodDark,
        alpha: 0.72 + Math.random() * 0.2,
        rotation: Math.random() * Math.PI * 2,
        blobs,
      });
    }
    if (this.splatters.length > 60) {
      this.splatters.splice(0, this.splatters.length - 60);
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, kind: Particle['kind']): void {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 65 + Math.random() * 170;
      this.spawnParticle({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: kind === 'spark' ? 6 + Math.random() * 6 : 4 + Math.random() * 4,
        color,
        maxLife: 0.45 + Math.random() * 0.35,
        gravity: kind === 'spark' ? 90 : 380,
        kind,
      });
    }
  }

  private spawnParticle(params: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    color: string;
    maxLife: number;
    gravity: number;
    kind: Particle['kind'];
  }): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    p.active = true;
    p.x = params.x;
    p.y = params.y;
    p.vx = params.vx;
    p.vy = params.vy;
    p.size = params.size;
    p.color = params.color;
    p.alpha = 1;
    p.life = 0;
    p.maxLife = params.maxLife;
    p.gravity = params.gravity;
    p.kind = params.kind;
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 9;
  }

  private spawnFloatingText(
    text: string,
    subtext: string | undefined,
    x: number,
    y: number,
    color: string,
    stroke: string,
    scale = 1
  ): void {
    this.floatingTexts.push({
      text,
      subtext,
      x,
      y,
      vy: -38,
      life: 0,
      maxLife: 1.25,
      color,
      stroke,
      scale,
    });
  }

  // ===== Snapshot & Main Loop =====

  private emitSnapshot(): void {
    const occ = computeBoardOccupancy(this.levelDef.board, this.blocks);
    const frankSeams = this.stitchSeams.filter((s) => s.isFrankenstein).length;
    this.onSnapshot({
      phase: this.phase,
      level: this.level,
      seed: this.levelDef.seed,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      filledCells: occ.filledCount,
      totalCells: occ.totalCells,
      cuts: this.cuts,
      stitches: this.stitches,
      frankensteins: this.frankensteins,
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      tool: this.tool,
      muted: this.sfx.isMuted(),
      canUndo: this.undoStack.length > 0 || this.cutPlan !== null,
      canRotate: this.selectedBlockId !== null || this.blocks.some((b) => b.boardX === null),
      inCutMode: this.cutPlan !== null,
      cutSource: this.cutPlan?.source ?? null,
      activeBlockCount: this.blocks.length,
      stitchSeamCount: this.stitchSeams.length,
      frankensteinSeamCount: frankSeams,
      hintMessage: this.hintTimer > 0 ? this.hintMessage : null,
      isNewBest: this.isNewBest,
    });
  }

  private loop(ts: number): void {
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.time += dt;

    // Real-time shake decay & camera smooth damping (runs even during hitstop!)
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const shakeMag = this.trauma * this.trauma * 12;
    const shakeX = (Math.random() - 0.5) * 2 * shakeMag;
    const shakeY = (Math.random() - 0.5) * 2 * shakeMag;

    const camLerp = 1 - Math.exp(-8.5 * dt);
    this.cameraZoom += (this.targetZoom - this.cameraZoom) * camLerp;
    this.cameraFocusX += (this.targetFocusX - this.cameraFocusX) * camLerp;
    this.cameraFocusY += (this.targetFocusY - this.cameraFocusY) * camLerp;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else {
      this.stepSimulation(dt);
    }

    renderGameScene(this.ctx, {
      layout: this.layout,
      board: this.levelDef.board,
      blocks: this.blocks,
      splatters: this.splatters,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      time: this.time,
      tool: this.tool,
      pointerX: this.pointerX,
      pointerY: this.pointerY,
      draggingBlockId: this.draggingBlockId,
      selectedBlockId: this.selectedBlockId,
      hoveredBlockId: this.hoveredBlockId,
      hoverDropPos: this.hoverDropPos,
      cutPlan: this.cutPlan,
      manualCutHover: this.manualCutHover,
      stitchSeams: this.stitchSeams,
      hoveredSeam: this.hoveredSeam,
      stitchAnim: this.stitchAnim,
      hint: this.hint,
      cameraZoom: this.cameraZoom,
      cameraFocusX: this.cameraFocusX,
      cameraFocusY: this.cameraFocusY,
      shakeX,
      shakeY,
      overBin: this.overBin,
      victoryPulse: this.victoryPulse,
      isTitle: this.phase === 'title',
    });

    this.rafId = requestAnimationFrame(this.loop.bind(this));
  }

  private stepSimulation(dt: number): void {
    if (this.phase === 'playing') {
      this.elapsedSeconds += dt;
      const wholeSec = Math.floor(this.elapsedSeconds);
      if (wholeSec !== this.lastSnapSecond) {
        this.lastSnapSecond = wholeSec;
        this.emitSnapshot();
      }
    }

    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) {
        this.hint = null;
        this.hintMessage = null;
        this.emitSnapshot();
      }
    }

    // Smooth scissor cut animation
    if (this.cutPlan && this.cutAutoAnim) {
      this.cutPlan.progress += dt * 2.55;
      if (this.cutPlan.progress >= 1) {
        this.cutPlan.progress = 1;
        this.completeOverlapCut();
      }
    }

    // Smooth sewing needle animation
    if (this.stitchAnim) {
      this.stitchAnim.progress += dt / this.stitchAnim.duration;
      if (this.stitchAnim.progress >= 1 && !this.stitchAnim.committed) {
        this.stitchAnim.committed = true;
        const finished = this.stitchAnim.seam;
        this.stitchAnim = null;
        this.commitStitch(finished);
      }
    }

    // Smoothly damp block positions, squash/stretch, lift, and mood timers
    const posEase = 1 - Math.exp(-15 * dt);
    const scaleEase = 1 - Math.exp(-14 * dt);
    for (const blk of this.blocks) {
      if (blk.id !== this.draggingBlockId) {
        blk.renderX += (blk.worldX - blk.renderX) * posEase;
        blk.renderY += (blk.worldY - blk.renderY) * posEase;
      }
      const targetLift = blk.id === this.draggingBlockId ? 1 : 0;
      blk.lift += (targetLift - blk.lift) * posEase;
      blk.scaleX += (1 - blk.scaleX) * scaleEase;
      blk.scaleY += (1 - blk.scaleY) * scaleEase;
      blk.wiggle = Math.max(0, blk.wiggle - dt * 1.9);
      if (blk.moodTimer > 0) {
        blk.moodTimer -= dt;
        if (blk.moodTimer <= 0) blk.moodOverride = null;
      }
    }

    // Update pooled particles
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }

    // Update floating text callouts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-2.2 * dt);
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }
}
